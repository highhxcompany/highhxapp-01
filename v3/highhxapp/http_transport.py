"""Bounded HTTP transport for interactive, authenticated workspace requests."""

from base64 import b64decode, b64encode
from contextlib import suppress
from http.client import HTTPConnection, HTTPSConnection, HTTPException
import json
import re
import socket
from threading import Event, Lock, Timer
from time import monotonic
from urllib.parse import urlencode, urlsplit, urlunsplit
from uuid import uuid4

METHODS = ("GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS")
LIMIT = 8 * 1024 * 1024
FIELD = re.compile(r"[!#$%&'*+.^_`|~0-9A-Za-z-]+")
VARIABLE = re.compile(r"{{([A-Za-z_][A-Za-z0-9_.-]*)}}")


def pairs(value):
    if not isinstance(value, list) or len(value) > 100:
        raise ValueError("Provide up to 100 name and value pairs.")
    if any(not isinstance(item, list) or len(item) != 2 or
           any(not isinstance(part, str) or len(part) > LIMIT for part in item) for item in value):
        raise ValueError("Invalid name and value pair.")
    return [(key, val) for key, val in value if key]


def body_bytes(mode, data):
    if mode == "none":
        return None, ""
    if mode in ("json", "graphql", "text"):
        if mode in ("json", "graphql"):
            json.loads(data)
        return data.encode(), "text/plain; charset=utf-8" if mode == "text" else "application/json"
    if mode == "binary":
        return b64decode(data, validate=True), "application/octet-stream"
    if mode == "form":
        return urlencode(pairs(json.loads(data))).encode(), "application/x-www-form-urlencoded"
    if mode == "multipart":
        boundary = uuid4().hex
        chunks = bytearray()
        rows = json.loads(data)
        if not isinstance(rows, list) or len(rows) > 100:
            raise ValueError("Multipart supports up to 100 fields.")
        for row in rows:
            name = row["name"]
            filename = row.get("filename")
            for part in (name, filename or ""):
                if not isinstance(part, str) or re.search(r'["\\\x00-\x1f\x7f]', part):
                    raise ValueError("Invalid multipart field name or filename.")
            disposition = f'Content-Disposition: form-data; name="{name}"'
            if filename:
                disposition += f'; filename="{filename}"\r\nContent-Type: application/octet-stream'
            chunks.extend(f"--{boundary}\r\n{disposition}\r\n\r\n".encode())
            chunks.extend(b64decode(row["value"], validate=True) if filename else row["value"].encode())
            chunks.extend(b"\r\n")
            if len(chunks) > LIMIT:
                raise ValueError("Request body exceeds 8 MiB.")
        chunks.extend(f"--{boundary}--\r\n".encode())
        return bytes(chunks), f"multipart/form-data; boundary={boundary}"
    raise ValueError("Unsupported request body type.")


class ActiveRequest:
    def __init__(self, connection):
        self.connection = connection
        self.stopped = Event()
        self.socket = None

    def interrupt(self):
        self.stopped.set()
        connection_socket = self.socket or self.connection.sock
        if connection_socket is not None:
            with suppress(OSError):
                connection_socket.shutdown(socket.SHUT_RDWR)


class HttpTransport:
    def __init__(self, factory=None):
        self.factory = factory or self.connect
        self.active = {}
        self.lock = Lock()

    @staticmethod
    def connect(scheme, host, port, timeout):
        factory = HTTPSConnection if scheme == "https" else HTTPConnection
        return factory(host, port, timeout=timeout)

    def cancel(self, owner, key):
        with self.lock:
            request = self.active.get((owner, key))
            if request:
                request.interrupt()
            return bool(request)

    def send(self, owner, key, request, variables):
        def expand(text):
            def replace(match):
                if match[1] not in variables:
                    raise ValueError(f"Missing variable: {match[1]}")
                return variables[match[1]]
            return VARIABLE.sub(replace, text)

        method = request.get("method", "GET")
        if method not in METHODS:
            raise ValueError("Unsupported HTTP method.")
        parsed = urlsplit(expand(request["url"]))
        if (parsed.scheme not in ("http", "https") or not parsed.hostname or parsed.username is not None
                or parsed.password is not None or re.search(r"[\x00-\x20\x7f]", parsed.geturl())):
            raise ValueError("Enter an HTTP or HTTPS URL without embedded credentials.")
        query = [(expand(k), expand(v)) for k, v in pairs(request.get("query", []))]
        headers = {}
        for name, value in pairs(request.get("headers", [])):
            self.header(headers, expand(name), expand(value))
        auth = request.get("auth", {})
        mode = auth.get("mode", "none")
        if mode == "basic":
            user, password = expand(auth["user"]), expand(auth["value"])
            if ":" in user:
                raise ValueError("Basic authentication usernames cannot contain a colon.")
            self.header(headers, "Authorization", "Basic " + b64encode(f"{user}:{password}".encode()).decode())
        elif mode == "bearer":
            self.header(headers, "Authorization", "Bearer " + expand(auth["value"]))
        elif mode == "key":
            if auth.get("location") == "query":
                query.append((expand(auth["user"]), expand(auth["value"])))
            else:
                self.header(headers, expand(auth["user"]), expand(auth["value"]))
        elif mode != "none":
            raise ValueError("Unsupported authentication mode.")
        query_string = "&".join(filter(None, [parsed.query, urlencode(query)]))
        target = urlunsplit(("", "", parsed.path or "/", query_string, ""))
        payload, media = body_bytes(request.get("mode", "none"), expand(request.get("body", "")))
        if payload is not None and len(payload) > LIMIT:
            raise ValueError("Request body exceeds 8 MiB.")
        if media and "content-type" not in headers:
            headers["content-type"] = media
        timeout = float(request.get("timeout", 20))
        if not 0.2 <= timeout <= 120:
            raise ValueError("Timeout must be between 0.2 and 120 seconds.")
        active = ActiveRequest(self.factory(parsed.scheme, parsed.hostname, parsed.port, timeout))
        indexed = (owner, key)
        with self.lock:
            if indexed in self.active or sum(current == owner for current, _ in self.active) >= 4:
                raise ValueError("Too many active requests.")
            self.active[indexed] = active
        clock = monotonic()
        timer = Timer(timeout, active.interrupt)
        timer.daemon = True
        timer.start()
        try:
            active.connection.connect()
            if active.stopped.is_set():
                raise ValueError("Request cancelled or timed out.")
            active.connection.request(method, target, payload, headers)
            # Keep a socket reference for servers that close after the response.
            transport_socket = active.socket = active.connection.sock
            response = active.connection.getresponse()
            with response:
                chunks = bytearray()
                while not active.stopped.is_set():
                    remaining = timeout - (monotonic() - clock)
                    if remaining <= 0:
                        raise ValueError("Request timed out.")
                    if transport_socket is not None:
                        transport_socket.settimeout(remaining)
                    chunk = response.read1(min(65536, LIMIT - len(chunks) + 1))
                    chunks.extend(chunk)
                    if len(chunks) > LIMIT:
                        raise ValueError("Response body exceeds 8 MiB.")
                    if not chunk:
                        break
                if active.stopped.is_set():
                    raise ValueError("Request cancelled or timed out.")
                media_type = response.headers.get_content_type()
                encoding = response.headers.get_content_charset() or "utf-8"
                textual = not chunks or media_type.startswith("text/") or any(
                    kind in media_type for kind in ("json", "xml", "javascript", "graphql", "form-urlencoded")
                )
                try:
                    text = chunks.decode(encoding, errors="replace") if textual else ""
                except LookupError:
                    text = chunks.decode("utf-8", errors="replace")
                return {"status": response.status, "reason": response.reason, "headers": response.getheaders(),
                        "time_ms": round((monotonic() - clock) * 1000), "size": len(chunks),
                        "text": text, "binary": b64encode(chunks).decode() if not textual else "",
                        "origin": parsed.hostname}
        except TimeoutError as exc:
            raise ValueError("Request timed out.") from exc
        except (OSError, HTTPException) as exc:
            raise ValueError("Request cancelled or timed out." if active.stopped.is_set() else
                             f"HTTP connection failed ({type(exc).__name__}).") from exc
        finally:
            timer.cancel()
            active.connection.close()
            with self.lock:
                self.active.pop(indexed, None)

    @staticmethod
    def header(headers, name, value):
        if (not FIELD.fullmatch(name) or name.lower() in ("content-length", "transfer-encoding", "host", "connection")
                or re.search(r"[\x00-\x1f\x7f]", value)):
            raise ValueError("Invalid or reserved HTTP header.")
        try:
            value.encode("latin-1")
        except UnicodeEncodeError as exc:
            raise ValueError("HTTP header values must be Latin-1.") from exc
        headers[name.lower()] = value
