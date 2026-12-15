"""An explicitly started loopback HTTP server for saved development fixtures."""

from hmac import compare_digest
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import re
import secrets
from threading import Lock, RLock, Thread
from time import sleep
from urllib.parse import urlsplit

from .local_database import LocalDatabase


SCHEMA = (("CREATE TABLE fixtures (name TEXT PRIMARY KEY, routes TEXT NOT NULL)",),)
METHODS = {"GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS", "HEAD"}
HEADER = re.compile(r"[A-Za-z0-9!#$%&'*+.^_`|~-]+")


class MockWorkspace:
    def __init__(self, vault):
        self.db = LocalDatabase(vault / ".highhx-mock.sqlite3", SCHEMA)
        self.guard = Lock()
        self.lifecycle = RLock()
        self.server = None
        self.token = ""

    @staticmethod
    def validate(routes):
        if not isinstance(routes, list) or not 1 <= len(routes) <= 100:
            raise ValueError("Configure 1–100 mock endpoints.")
        result = {}
        for route in routes:
            method, path = route["method"], route["path"]
            if method not in METHODS or not re.fullmatch(r"/[A-Za-z0-9/_~.%:-]{0,250}", path):
                raise ValueError("Choose an HTTP method and exact local route.")
            status, delay = route.get("status", 200), route.get("delay", 0)
            if type(status) is not int or not 200 <= status <= 599 or type(delay) is not int or not 0 <= delay <= 5000:
                raise ValueError("Invalid response status or delay.")
            headers = route.get("headers", {})
            if not isinstance(headers, dict) or len(headers)>30 or any(
                not HEADER.fullmatch(key) or key.lower() in {"content-length","transfer-encoding","connection","set-cookie","access-control-allow-origin"}
                or not isinstance(value, str) or not re.fullmatch(r"[\x20-\x7e]{0,1000}", value) for key,value in headers.items()):
                raise ValueError("Invalid or restricted response headers.")
            payload = route.get("body", "").encode()
            if len(payload)>256*1024 or (method,path) in result:
                raise ValueError("Mock routes must be distinct, with bodies up to 256 KiB.")
            result[method,path] = status, delay, headers, payload
        return result

    def action(self, data):
        with self.lifecycle:
            return self.dispatch(data)

    def dispatch(self, data):
        action = data.get("action")
        if action == "stop":
            self.close()
            return {"ok": True}
        if action == "status":
            with self.guard:
                return {"url": f"http://127.0.0.1:{self.server.server_port}" if self.server else "", "token": self.token}
        with self.db.transaction() as db:
            if action == "list":
                return [{"name": row[0], "routes": json.loads(row[1])} for row in db.execute("SELECT name,routes FROM fixtures ORDER BY name")]
            name = data["name"]
            if not isinstance(name,str) or not name.strip() or len(name)>100:
                raise ValueError("Enter a mock configuration name.")
            if action == "save":
                self.validate(data["routes"])
                db.execute("INSERT INTO fixtures VALUES (?,?) ON CONFLICT(name) DO UPDATE SET routes=excluded.routes",
                           (name,json.dumps(data["routes"])))
                return {"ok":True}
            row = db.execute("SELECT routes FROM fixtures WHERE name=?", (name,)).fetchone()
            if action != "start" or row is None:
                raise ValueError("Choose a saved mock configuration.")
            routes = self.validate(json.loads(row[0]))
        port = data.get("port", 0)
        if type(port) is not int or not 0 <= port <= 65535:
            raise ValueError("Enter a port between 0 and 65535.")
        self.close()
        token = secrets.token_urlsafe(24)

        class Handler(BaseHTTPRequestHandler):
            def setup(self):
                super().setup()
                self.connection.settimeout(8)

            def log_message(self, *args):
                pass

            def handle_route(self):
                supplied = self.headers.get("Authorization", "")
                if self.headers.get("Host") != f"127.0.0.1:{self.server.server_port}" or not compare_digest(supplied.encode(), ("Bearer " + token).encode()):
                    self.send_error(403)
                    return
                entry = routes.get((self.command, urlsplit(self.path).path))
                if not entry:
                    self.send_error(404)
                    return
                code, delay, headers, payload = entry
                sleep(delay / 1000)
                self.send_response(code)
                for key, value in headers.items():
                    self.send_header(key, value)
                if code in (204, 304):
                    payload = b""
                self.send_header("Content-Length", str(len(payload)))
                self.end_headers()
                if self.command != "HEAD":
                    self.wfile.write(payload)

        for method in METHODS:
            setattr(Handler, "do_" + method, Handler.handle_route)
        with self.guard:
            self.server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
            self.token = token
            Thread(target=self.server.serve_forever, daemon=True, name="mock-workspace").start()
        return self.action({"action":"status"})

    def close(self):
        with self.lifecycle:
            with self.guard:
                server, self.server = self.server, None
                self.token = ""
            if server:
                server.shutdown()
                server.server_close()
