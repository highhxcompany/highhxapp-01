"""Application service for the local API workbench."""

from collections import OrderedDict
from email.message import Message
from http.cookiejar import CookieJar
import json
from threading import Lock
from urllib.parse import urlsplit
from urllib.request import Request
from uuid import UUID

from highhxapp.http_collections import HttpCollections
from highhxapp.http_transport import HttpTransport, VARIABLE, pairs


class CookieResponse:
    def __init__(self, headers):
        self.headers = Message()
        for key, value in headers:
            self.headers[key] = value

    def info(self):
        return self.headers


class HttpWorkspace:
    def __init__(self, root, transport=None):
        self.collections = HttpCollections(root)
        self.transport = HttpTransport() if transport is None else transport
        self.cookies = OrderedDict()
        self.cookie_lock = Lock()

    def cookie_jar(self, owner):
        jar = self.cookies.setdefault(owner, CookieJar())
        self.cookies.move_to_end(owner)
        if len(self.cookies) > 128:
            self.cookies.popitem(last=False)
        return jar

    @staticmethod
    def assertions(rules, response):
        outcomes = []
        for field, expected in pairs(rules):
            if field == "status":
                ok = str(response["status"]) == expected
            elif field == "body contains":
                ok = expected in response["text"]
            elif field == "time below ms":
                ok = response["time_ms"] < int(expected)
            elif field.lower().startswith("header "):
                key = field[7:].lower()
                ok = any(k.lower() == key and v == expected for k, v in response["headers"])
            elif field.startswith("json "):
                try:
                    value = json.loads(response["text"])
                    for part in field[5:].split("."):
                        value = value[int(part)] if isinstance(value, list) else value[part]
                    ok = value == json.loads(expected)
                except (KeyError, TypeError, ValueError, IndexError):
                    ok = False
            else:
                raise ValueError("Unknown response assertion field.")
            outcomes.append({"field": field, "passed": ok})
        return outcomes

    def action(self, owner, data):
        action = data.get("action")
        if action in ("send", "cancel", "oauth"):
            key = UUID(data["key"]).hex
            if action == "cancel":
                return {"cancelled": self.transport.cancel(owner, key)}
            if action == "oauth":
                endpoint = data["url"].strip()
                if urlsplit(endpoint).scheme != "https":
                    raise ValueError("Use an HTTPS OAuth token endpoint.")
                fields = [["grant_type", "client_credentials"], ["client_id", data["client_id"]],
                          ["client_secret", data["client_secret"]]]
                if data.get("scope"):
                    fields.append(["scope", data["scope"]])
                request = {"method": "POST", "url": endpoint, "mode": "form", "body": json.dumps(fields)}
                response = self.transport.send(owner, key, request, {})
                if not 200 <= response["status"] < 300:
                    raise ValueError(f'OAuth token endpoint returned HTTP {response["status"]}.')
                result = json.loads(response["text"])
                if not isinstance(result.get("access_token"), str) or not result["access_token"]:
                    raise ValueError("OAuth endpoint did not return an access token.")
                return {"access_token": result["access_token"], "expires_in": result.get("expires_in")}
            variables = self.collections.action("environment", {"name": data.get("environment", "")})
            variables.update(pairs(data.get("secrets", [])))
            req = dict(data["request"])
            cookie_request = None
            cookie_jar = None
            if data.get("cookies"):
                def replace(match):
                    return variables.get(match[1], match[0])
                cookie_url = VARIABLE.sub(replace, req["url"])
                if urlsplit(cookie_url).scheme not in ("https", "http"):
                    raise ValueError("Cookie mode requires an HTTP or HTTPS URL.")
                cookie_request = Request(cookie_url)
                with self.cookie_lock:
                    cookie_jar = self.cookie_jar(owner)
                    cookie_jar.add_cookie_header(cookie_request)
                    cookie = cookie_request.get_header("Cookie")
                if cookie and not any(k.lower() == "cookie" for k, _ in pairs(req.get("headers", []))):
                    req["headers"] = req.get("headers", []) + [["Cookie", cookie]]
            response = self.transport.send(owner, key, req, variables)
            if cookie_request:
                with self.cookie_lock:
                    cookie_jar.extract_cookies(CookieResponse(response["headers"]), cookie_request)
            self.collections.add_history(req, response)
            response["assertions"] = self.assertions(req.get("assertions", []), response)
            return response
        if action in ("cookies", "clear_cookies"):
            with self.cookie_lock:
                if action == "clear_cookies":
                    self.cookies.pop(owner, None)
                jar = self.cookie_jar(owner)
                jar.clear_expired_cookies()
                return [{"name": cookie.name, "domain": cookie.domain, "path": cookie.path,
                         "secure": cookie.secure} for cookie in jar]
        return self.collections.action(action, data)
