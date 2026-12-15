"""Vault persistence and interchange for HTTP requests."""

from datetime import datetime, timezone
import json
from pathlib import Path
import shlex
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit
from uuid import uuid4
from highhxapp.http_transport import METHODS, VARIABLE, pairs
from highhxapp.local_database import LocalDatabase

SCHEMA = ((
    "CREATE TABLE requests (id TEXT PRIMARY KEY, collection TEXT NOT NULL, folder TEXT NOT NULL, name TEXT NOT NULL, content TEXT NOT NULL)",
    "CREATE INDEX requests_group ON requests(collection,folder,name)",
    "CREATE TABLE environments (name TEXT PRIMARY KEY, variables TEXT NOT NULL)",
    "CREATE TABLE history (id INTEGER PRIMARY KEY, time TEXT NOT NULL, name TEXT, method TEXT, status INTEGER, size INTEGER, duration INTEGER)",
),)
SENSITIVE = {"authorization", "proxy-authorization", "cookie", "set-cookie", "x-api-key", "api-key",
             "apikey", "access-token", "accesstoken", "refresh-token", "refreshtoken", "id-token", "idtoken",
             "client-secret", "clientsecret", "password",
             "x-auth-token", "token", "private-token"}


def private_field(name, custom):
    return name.casefold().replace("_", "-") in SENSITIVE or name.casefold() == custom


def safe_fields(value, custom):
    return [[key, val] for key, val in pairs(value)
            if not private_field(key, custom) or VARIABLE.fullmatch(val)]


def safe_url(url, custom):
    parts = urlsplit(url)
    fields = parse_qsl(parts.query, keep_blank_values=True)
    cleaned = safe_fields([list(pair) for pair in fields], custom)
    query = urlencode(pairs(cleaned), safe="{}") if len(cleaned) != len(fields) else parts.query
    return urlunsplit(parts._replace(netloc=parts.netloc.rsplit("@", 1)[-1], query=query))



def scrub_secrets(value, custom):
    if isinstance(value, list):
        return [scrub_secrets(item, custom) for item in value]
    if not isinstance(value, dict):
        return value
    return {
        name: (val if isinstance(val, str) and VARIABLE.fullmatch(val) else "")
        if private_field(name, custom) else scrub_secrets(val, custom)
        for name, val in value.items()
    }


def safe_body(mode, body, custom):
    if mode not in {"json", "graphql", "form", "multipart"} or not body:
        return body
    try:
        data = json.loads(body)
    except json.JSONDecodeError as error:
        raise ValueError("Fix the structured request body before sharing or saving it.") from error
    if mode == "form":
        clean = safe_fields(data, custom)
    elif mode == "multipart":
        clean = [item for item in data if not private_field(item["name"], custom)
                 or VARIABLE.fullmatch(item["value"])]
    else:
        clean = scrub_secrets(data, custom)
    return body if data == clean else json.dumps(clean, ensure_ascii=False, separators=(",", ":"))


def redact(request):
    fields = ("id", "collection", "folder", "name", "method", "url", "headers", "query", "auth", "mode", "body", "timeout", "assertions")
    clean = {field: request[field] for field in fields if field in request}
    auth = dict(clean.get("auth", {}))
    custom = auth.get("user", "").casefold() if auth.get("mode") == "key" else ""
    clean["headers"] = safe_fields(clean.get("headers", []), custom)
    if "query" in clean:
        clean["query"] = safe_fields(clean["query"], custom)
    if "url" in clean:
        clean["url"] = safe_url(clean["url"], custom)
    if "body" in clean:
        clean["body"] = safe_body(clean.get("mode"), clean["body"], custom)
    if auth.get("value") and not VARIABLE.fullmatch(auth["value"]):
        auth["value"] = ""
    clean["auth"] = auth
    return clean


def imported(name, method, url, headers=None, mode="none", body="", query=None, auth=None, folder=""):
    if method not in METHODS or not isinstance(url, str):
        raise ValueError("Imported requests must have a supported method and a URL.")
    return {"name": str(name)[:150], "method": method, "url": url, "headers": headers or [],
            "mode": mode, "body": body, "query": query or [], "auth": auth or {}, "folder": folder}


def curl_read(text):
    args = shlex.split(text.replace("\\\n", ""))
    if not args or args.pop(0) != "curl":
        raise ValueError("Paste a cURL command beginning with curl.")
    method, url, mode, body, headers, auth, query = "", "", "none", "", [], {}, []
    options = {"-X": "method", "--request": "method", "--url": "url", "-H": "header", "--header": "header",
               "-d": "data", "--data": "data", "--data-raw": "data", "--data-binary": "data",
               "--json": "json", "-u": "basic", "--user": "basic", "--url-query": "query"}
    while args:
        arg = args.pop(0)
        if arg in ("-I", "--head"):
            method = "HEAD"
        elif arg in ("-s", "--silent", "-S", "--show-error"):
            continue
        elif arg in options and args:
            value = args.pop(0)
            kind = options[arg]
            if kind == "method":
                method = value.upper()
            elif kind == "url":
                url = value
            elif kind == "header":
                key, separator, item = value.partition(":")
                if not separator:
                    raise ValueError("Invalid cURL header.")
                headers.append([key, item.strip()])
            elif kind == "basic":
                key, _, item = value.partition(":")
                auth = {"mode": "basic", "user": key, "value": item}
            elif kind == "query":
                key, _, item = value.partition("=")
                query.append([key, item])
            else:
                if value.startswith("@") and arg != "--data-raw":
                    raise ValueError("Select upload files in the workspace.")
                mode, body = ("json" if kind == "json" else "text"), value
        elif not arg.startswith("-") and not url:
            url = arg
        else:
            raise ValueError(f"Unsupported cURL argument: {arg.split('=')[0][:40]}")
    if not url:
        raise ValueError("cURL URL is missing.")
    return imported("Imported cURL request", method or ("GET" if mode == "none" else "POST"), url,
                    headers, mode, body, query, auth)


def curl_write(doc):
    from highhxapp.http_transport import body_bytes
    from urllib.parse import urlencode
    doc = redact(doc)
    result = ["curl", "--request", doc["method"]]
    for key, val in doc["headers"]:
        result.extend(["--header", f"{key}: {val}"])
    if doc["mode"] in ("binary", "multipart"):
        raise ValueError("cURL export supports text, JSON, GraphQL, and URL-encoded bodies.")
    data, media = body_bytes(doc["mode"], doc["body"])
    if data is not None:
        if not any(name.lower() == "content-type" for name, _ in doc["headers"]):
            result.extend(["--header", f"Content-Type: {media}"])
        result.extend(["--data-raw", data.decode()])
    if doc["auth"].get("mode") == "key":
        key = doc["auth"].get("user", "")
        value = doc["auth"].get("value", "")
        if key and value:
            args = (doc.setdefault("query", []) + [[key, value]]) if doc["auth"].get("location") == "query" else None
            if args is None:
                result.extend(["--header", f"{key}: {value}"])
            else:
                doc["query"] = args
    if doc["auth"].get("mode") == "basic":
        result.extend(["--user", doc["auth"].get("user", "") + ":" + doc["auth"].get("value", "")])
    elif doc["auth"].get("mode") == "bearer" and doc["auth"].get("value"):
        result.extend(["--header", "Authorization: Bearer " + doc["auth"]["value"]])
    url = doc["url"]
    if doc.get("query"):
        url = url.split("#", 1)[0]
        url += ("&" if "?" in url else "?") + urlencode(pairs(doc["query"]), safe="{}")
    return shlex.join([*result, "--url", url])


def postman_read(doc):
    def visit(items, folder=""):
        for item in items:
            name = item.get("name", "Request")
            if "item" in item:
                yield from visit(item["item"], "/".join(filter(None, [folder, name])))
                continue
            req = item["request"]
            if isinstance(req, str):
                yield imported(name, "GET", req, folder=folder)
                continue
            url = req["url"]
            url = url if isinstance(url, str) else url["raw"]
            headers = [[h["key"], h["value"]] for h in req.get("header", []) if not h.get("disabled")]
            body = req.get("body") or {}
            mode = body.get("mode", "none")
            data = body.get("raw", "")
            if mode == "raw":
                mode = "json" if body.get("options", {}).get("raw", {}).get("language") == "json" else "text"
            elif mode == "urlencoded":
                mode, data = "form", json.dumps([[p["key"], p["value"]] for p in body["urlencoded"] if not p.get("disabled")])
            elif mode == "graphql":
                data = json.dumps({"query": body["graphql"]["query"], "variables": json.loads(body["graphql"].get("variables") or "{}")})
            elif mode == "formdata":
                if any(p.get("type") == "file" and not p.get("disabled") for p in body[mode]):
                    raise ValueError("Select Postman multipart upload files in the workspace before saving.")
                data = json.dumps([{"name": p["key"], "value": p["value"]} for p in body[mode] if not p.get("disabled")])
                mode = "multipart"
            elif mode != "none":
                raise ValueError(f"Unsupported Postman body mode: {mode}")
            auth = req.get("auth") or {}
            auth_type = auth.get("type")
            attrs = {pair["key"]: pair["value"] for pair in auth.get(auth_type, [])}
            config = {"basic": {"mode": "basic", "user": attrs.get("username", ""), "value": attrs.get("password", "")},
                      "bearer": {"mode": "bearer", "value": attrs.get("token", "")},
                      "apikey": {"mode": "key", "user": attrs.get("key", ""), "location": attrs.get("in", "header"), "value": attrs.get("value", "")}}
            yield imported(name, req.get("method", "GET"), url, headers, mode, data, auth=config.get(auth_type), folder=folder)
    return list(visit(doc["item"]))


def openapi_read(doc):
    servers = doc.get("servers", [])
    if not servers or not servers[0].get("url", "").startswith(("http://", "https://")):
        raise ValueError("An absolute OpenAPI server URL is required.")
    server = servers[0]["url"].rstrip("/")
    output = []
    for path, item in doc["paths"].items():
        for method, op in item.items():
            if method.upper() not in METHODS:
                continue
            url, query, headers = server + path, [], []
            for param in [*item.get("parameters", []), *op.get("parameters", [])]:
                if "$ref" in param:
                    continue
                key = param["name"]
                example = param.get("example", param.get("schema", {}).get("default", "{{" + key + "}}"))
                if param["in"] == "path":
                    url = url.replace("{" + key + "}", str(example))
                elif param["in"] in ("query", "header") and (param.get("required") or "example" in param):
                    (query if param["in"] == "query" else headers).append([key, str(example)])
            payload = op.get("requestBody", {}).get("content", {}).get("application/json")
            mode, body = ("json", json.dumps(payload.get("example", {}))) if payload is not None else ("none", "")
            output.append(imported(op.get("summary") or op.get("operationId") or path, method.upper(), url,
                                   headers, mode, body, query, folder=(op.get("tags") or [""])[0]))
    return output


def postman_write(name, requests):
    branches = {"": []}
    contents = branches[""]
    for row in requests:
        doc = redact(row)
        result = contents
        path = ""
        for folder in filter(None, doc["folder"].split("/")):
            path += "/" + folder
            if path not in branches:
                branch = {"name": folder, "item": []}
                result.append(branch)
                branches[path] = branch["item"]
            result = branches[path]
        from urllib.parse import urlencode
        url = doc["url"]
        if doc.get("query"):
            url = url.split("#", 1)[0] + ("&" if "?" in url else "?") + urlencode(pairs(doc["query"]), safe="{}")
        req = {"method": doc["method"], "url": url, "header": [{"key": k, "value": v} for k, v in doc["headers"]]}
        mode, body, auth = doc["mode"], doc["body"], doc["auth"]
        if mode in ("json", "text", "graphql"):
            req["body"] = {"mode": "raw", "raw": body, "options": {"raw": {"language": "text" if mode == "text" else "json"}}}
        elif mode == "form":
            req["body"] = {"mode": "urlencoded", "urlencoded": [{"key": k, "value": v} for k, v in pairs(json.loads(body))]}
        elif mode == "multipart":
            fields = json.loads(body)
            if any(field.get("filename") for field in fields):
                raise ValueError("Postman export cannot include local multipart file bytes.")
            req["body"] = {"mode": "formdata", "formdata": [{"key": f["name"], "value": f["value"], "type": "text"} for f in fields]}
        elif mode == "binary":
            raise ValueError("Postman export cannot include local binary file bytes.")
        kind = auth.get("mode")
        auth_items = {"basic": {"username": auth.get("user", ""), "password": auth.get("value", "")},
                      "bearer": {"token": auth.get("value", "")},
                      "apikey": {"key": auth.get("user", ""), "value": auth.get("value", ""), "in": auth.get("location", "header")}}
        if kind == "key":
            kind = "apikey"
        if kind in auth_items:
            req["auth"] = {"type": kind, kind: [{"key": k, "value": v, "type": "string"} for k, v in auth_items[kind].items()]}
        result.append({"name": doc["name"], "request": req})
    return {"info": {"name": name, "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json"}, "item": contents}


class HttpCollections:
    def __init__(self, root: Path):
        self.db = LocalDatabase(root / ".highhx-http.sqlite3", SCHEMA)

    def save(self, connection, request, collection):
        key = request.get("id", "") or uuid4().hex
        if not isinstance(key, str) or len(key) != 32:
            raise ValueError("Invalid request identifier.")
        clean = redact(request)
        collection = collection.strip()
        name = clean.get("name", "").strip()
        folder = clean.get("folder", "").strip("/")
        if not name or not collection or any(len(v) > 150 for v in (name, collection, folder)):
            raise ValueError("Enter a collection and request name, each up to 150 characters.")
        clean.update(id=key, collection=collection, name=name, folder=folder)
        encoded = json.dumps(clean)
        if len(encoded) > 12 * 1024 * 1024:
            raise ValueError("Saved request is too large.")
        connection.execute("INSERT INTO requests VALUES (?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET "
                           "collection=excluded.collection,folder=excluded.folder,name=excluded.name,content=excluded.content",
                           (key, collection, folder, name, encoded))
        return clean

    def add_history(self, request, response):
        with self.db.transaction() as db:
            db.execute("INSERT INTO history(time,name,method,status,size,duration) VALUES (?,?,?,?,?,?)",
                       (datetime.now(timezone.utc).isoformat(), request.get("name", "")[:150], request["method"],
                        response["status"], response["size"], response["time_ms"]))
            db.execute("DELETE FROM history WHERE id NOT IN (SELECT id FROM history ORDER BY id DESC LIMIT 300)")

    def action(self, action, data):
        with self.db.transaction() as db:
            if action == "list":
                return {"requests": [dict(row) for row in db.execute("SELECT id,collection,folder,name FROM requests ORDER BY collection,folder,name")],
                        "environments": [row["name"] for row in db.execute("SELECT name FROM environments ORDER BY name")]}
            if action == "load":
                row = db.execute("SELECT content FROM requests WHERE id=?", (data["id"],)).fetchone()
                if row is None:
                    raise ValueError("Saved request was removed.")
                return json.loads(row["content"])
            if action == "save":
                return self.save(db, data["request"], data["collection"])
            if action == "delete":
                db.execute("DELETE FROM requests WHERE id=?", (data["id"],))
                return {"ok": True}
            if action in ("postman_import", "openapi_import"):
                requests = (postman_read if action == "postman_import" else openapi_read)(json.loads(data["text"]))
                if not 1 <= len(requests) <= 500:
                    raise ValueError("Import between 1 and 500 requests at a time.")
                for req in requests:
                    self.save(db, req, data["collection"])
                return {"count": len(requests)}
            if action in ("postman_export", "collection"):
                requests = [json.loads(row["content"]) for row in db.execute("SELECT content FROM requests WHERE collection=? ORDER BY folder,name", (data["collection"],))]
                if action == "collection":
                    return requests
                return postman_write(data["collection"], requests)
            if action == "curl_import":
                return curl_read(data["text"])
            if action == "curl_export":
                return {"command": curl_write(data["request"])}
            if action == "history":
                return [dict(row) for row in db.execute("SELECT * FROM history ORDER BY id DESC")]
            if action == "clear_history":
                db.execute("DELETE FROM history")
                return {"ok": True}
            if action == "environment":
                row = db.execute("SELECT variables FROM environments WHERE name=?", (data["name"],)).fetchone()
                return dict(json.loads(row["variables"])) if row else {}
            if action == "save_environment":
                name = data["name"].strip()
                variables = pairs(data["values"])
                if not name or len(name) > 150 or any(len(value) > 10000 for _, value in variables):
                    raise ValueError("Invalid environment name or value.")
                db.execute("INSERT INTO environments VALUES (?,?) ON CONFLICT(name) DO UPDATE SET variables=excluded.variables",
                           (name, json.dumps(variables)))
                return {"ok": True}
            if action == "delete_environment":
                db.execute("DELETE FROM environments WHERE name=?", (data["name"],))
                return {"ok": True}
        raise ValueError("Unknown HTTP workspace action.")
