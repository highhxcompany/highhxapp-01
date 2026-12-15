"""Exercise the HTTP workbench against real HTTP bytes on connected sockets."""

from collections import deque
from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPConnection
import json
import shutil
import ssl
import subprocess
from pathlib import Path
from socket import socketpair
from tempfile import TemporaryDirectory
from threading import Event, Thread
import unittest
from uuid import uuid4

from highhxapp.http_collections import curl_read, curl_write, openapi_read, postman_read, postman_write, redact
from highhxapp.http_transport import METHODS, HttpTransport
from highhxapp.http_workspace import HttpWorkspace


class SocketConnection(HTTPConnection):
    def __init__(self, host, port, timeout, wire):
        super().__init__(host, port, timeout=timeout)
        self.wire = wire

    def connect(self):
        self.sock = self.wire
        self.sock.settimeout(self.timeout)


class HTTPWorkspaceProtocol(unittest.TestCase):
    def setUp(self):
        storage = TemporaryDirectory()
        self.addCleanup(storage.cleanup)
        self.root = Path(storage.name)
        self.requests = deque()
        self.responses = deque()
        self.threads = []
        self.transport = HttpTransport(self.connection)
        self.workspace = HttpWorkspace(self.root, self.transport)

    def tearDown(self):
        for thread in self.threads:
            thread.join(3)
            self.assertFalse(thread.is_alive(), "Test server failed to finish")

    def connection(self, scheme, host, port, timeout):
        self.assertEqual(scheme, "http")
        client, server = socketpair()
        self.addCleanup(client.close)
        response = self.responses.popleft() if self.responses else self.ok

        def serve():
            with server, server.makefile("rb") as wire:
                server.settimeout(3)
                request_line = wire.readline().decode("ascii").rstrip()
                fields = {}
                while line := wire.readline().strip():
                    name, value = line.decode("latin-1").split(":", 1)
                    fields[name.lower()] = value.strip()
                body = wire.read(int(fields.get("content-length", 0)))
                self.requests.append((request_line, fields, body))
                response(server, request_line)
        thread = Thread(target=serve, daemon=True)
        self.threads.append(thread)
        thread.start()
        return SocketConnection(host, port, timeout, client)

    @staticmethod
    def ok(server, request_line):
        body = b'{"reply":"hello"}'
        headers = (f"HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {len(body)}\r\n"
                   "X-Trace: checked\r\nSet-Cookie: ticket=fixture; Path=/\r\n\r\n")
        server.sendall(headers.encode() + (b"" if request_line.startswith("HEAD ") else body))

    def send(self, owner="local", **fields):
        controls = {"action": "send", "key": uuid4().hex, "cookies": fields.pop("cookies", False)}
        controls["request"] = {"name": "fixture", "method": "GET", "url": "http://service.example/items", **fields}
        return self.workspace.action(owner, controls)

    def test_all_methods_headers_query_metadata_and_history(self):
        for method in METHODS:
            with self.subTest(method=method):
                result = self.send(method=method, headers=[["X-Probe", "yes"]], query=[["key", "A B"]])
                line, headers, _ = self.requests.popleft()
                self.assertEqual(line, f"{method} /items?key=A+B HTTP/1.1")
                self.assertEqual(headers["x-probe"], "yes")
                self.assertIn(("X-Trace", "checked"), result["headers"])
                self.assertEqual(result["status"], 200)
                self.assertEqual(result["size"], 0 if method == "HEAD" else 17)
                self.assertGreaterEqual(result["time_ms"], 0)
        self.assertEqual(len(self.workspace.action("local", {"action": "history"})), len(METHODS))

    def test_json_form_multipart_binary_and_authentication(self):
        cases = {
            "json": ('{"a":1}', b'{"a":1}', "application/json"),
            "form": ('[["first","A B"]]', b"first=A+B", "application/x-www-form-urlencoded"),
            "multipart": ('[{"name":"payload","filename":"tiny.bin","value":"AAE="}]', b"\x00\x01", "multipart/form-data"),
            "binary": ("AAE=", b"\x00\x01", "application/octet-stream"),
        }
        for mode, (payload, expected, mime) in cases.items():
            with self.subTest(mode=mode):
                self.send(method="POST", mode=mode, body=payload)
                _, headers, body = self.requests.popleft()
                self.assertIn(expected, body)
                self.assertIn(mime, headers["content-type"])
        for auth, header, expected in [
            ({"mode": "basic", "user": "alice", "value": "sample"}, "authorization", "Basic YWxpY2U6c2FtcGxl"),
            ({"mode": "bearer", "value": "sample"}, "authorization", "Bearer sample"),
            ({"mode": "key", "user": "X-Client-Key", "value": "sample"}, "x-client-key", "sample"),
        ]:
            self.send(auth=auth)
            self.assertEqual(self.requests.popleft()[1][header], expected)
        self.send(auth={"mode": "key", "user": "client_key", "location": "query", "value": "sample"})
        self.assertIn("client_key=sample", self.requests.popleft()[0])

    def test_cookie_isolation_clear_and_assertions(self):
        result = self.send("first", cookies=True, assertions=[["status", "200"], ["json reply", '"hello"'],
                                                             ["header X-Trace", "checked"], ["body contains", "wrong"]])
        self.assertEqual([record["passed"] for record in result["assertions"]], [True, True, True, False])
        self.assertNotIn("cookie", self.requests.popleft()[1])
        self.send("first", cookies=True)
        self.assertEqual(self.requests.popleft()[1]["cookie"], "ticket=fixture")
        self.send("second", cookies=True)
        self.assertNotIn("cookie", self.requests.popleft()[1])
        self.assertEqual(self.workspace.action("first", {"action": "clear_cookies"}), [])
        self.assertEqual(self.workspace.action("second", {"action": "cookies"})[0]["name"], "ticket")

    def test_connection_closed_and_timeout(self):
        self.responses.append(lambda server, line: None)
        with self.assertRaisesRegex(ValueError, "HTTP connection failed"):
            self.send()
        release = Event()
        self.responses.append(lambda server, line: release.wait(2))
        try:
            with self.assertRaisesRegex(ValueError, "timed out"):
                self.send(timeout=.2)
        finally:
            release.set()
        self.assertFalse(self.transport.active)

    def test_cancellation_is_scoped_to_request_owner(self):
        ready, release = Event(), Event()

        def hold(server, line):
            ready.set()
            release.wait(2)
        self.responses.append(hold)
        with ThreadPoolExecutor(max_workers=1) as pool:
            future = pool.submit(self.transport.send, "first", "key",
                                 {"url": "http://service.example/items", "timeout": 5}, {})
            try:
                self.assertTrue(ready.wait(2))
                self.assertFalse(self.transport.cancel("other", "key"))
                self.assertTrue(self.transport.cancel("first", "key"))
                with self.assertRaisesRegex(ValueError, "cancelled"):
                    future.result(2)
            finally:
                release.set()
        self.assertFalse(self.transport.active)

    @unittest.skipUnless(shutil.which("openssl"), "OpenSSL is unavailable")
    def test_https_rejects_untrusted_certificate_and_accepts_explicit_trust(self):
        key, cert = self.root / "fixture.key", self.root / "fixture.crt"
        config = self.root / "openssl.cnf"
        config.write_text("[req]\nprompt=no\ndistinguished_name=dn\nx509_extensions=server\n"
                          "[dn]\nCN=service.example\n[server]\nsubjectAltName=DNS:service.example\n",
                          encoding="utf-8")
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "1",
                        "-config", str(config), "-keyout", str(key), "-out", str(cert)],
                       capture_output=True, check=True, timeout=20)
        server_context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
        server_context.load_cert_chain(cert, key)

        def run_exchange(trusted):
            client, server = socketpair()
            self.addCleanup(client.close)
            def serve_tls():
                with server:
                    try:
                        with server_context.wrap_socket(server, server_side=True) as wire:
                            wire.recv(2048)
                            self.ok(wire, "GET")
                    except ssl.SSLError:
                        if trusted:
                            raise
            thread = Thread(target=serve_tls, daemon=True)
            self.threads.append(thread)
            thread.start()

            def factory(scheme, host, port, timeout):
                client.settimeout(timeout)
                connection = HttpTransport.connect(scheme, host, port, timeout)
                if trusted:
                    connection._context.load_verify_locations(cafile=cert)
                def connect():
                    connection.sock = connection._context.wrap_socket(client, server_hostname=host)
                connection.connect = connect
                return connection
            return HttpTransport(factory).send("local", uuid4().hex, {"url": "https://service.example/items"}, {})

        with self.assertRaisesRegex(ValueError, "SSLCertVerificationError"):
            run_exchange(False)
        self.assertEqual(json.loads(run_exchange(True)["text"]), {"reply": "hello"})

    def test_collection_interchange_redacts_known_authentication_fields(self):
        request = curl_read("curl -H 'Authorization: Bearer hidden' --url "
                            "'https://service.example/resources?access_token=hidden&safe=yes'")
        request.update(folder="Parent/Child", auth={"mode": "key", "location": "query", "user": "tenantKey", "value": "hidden"})
        request["query"] = [["tenantKey", "hidden"], ["refresh_token", "{{token}}"]]
        clean = redact(request)
        self.assertEqual(clean["query"], [["refresh_token", "{{token}}"]])
        self.assertEqual(clean["url"], "https://service.example/resources?safe=yes")
        repository = self.workspace.collections
        saved = repository.action("save", {"collection": "Local", "request": request})
        self.assertEqual(repository.action("load", {"id": saved["id"]}), saved)
        self.assertNotIn("hidden", json.dumps(saved))
        exported = postman_write("Local", [saved])
        self.assertEqual(postman_read(exported)[0]["folder"], "Parent/Child")
        self.assertNotIn("hidden", json.dumps(exported))
        self.assertNotIn("hidden", curl_write(request))

    def test_known_credentials_in_structured_bodies_are_redacted(self):
        cases = {
            "json": ('{"nested":{"password":"hidden","accessToken":"hidden","refresh_token":"{{session}}"}}',
                     {"nested": {"password": "", "accessToken": "", "refresh_token": "{{session}}"}}),
            "form": ('[["client_secret","hidden"],["query","keep"]]', [["query", "keep"]]),
            "multipart": ('[{"name":"token","value":"hidden"},{"name":"file","value":"AAE=", "filename":"data"}]',
                          [{"name": "file", "value": "AAE=", "filename": "data"}]),
        }
        for mode, (body, expected) in cases.items():
            with self.subTest(mode=mode):
                self.assertEqual(json.loads(redact({"mode": mode, "body": body})["body"]), expected)

    def test_openapi_import_preserves_variable_templates_and_json(self):
        result = openapi_read({
            "servers": [{"url": "https://service.example"}],
            "paths": {"/items/{id}": {"post": {"summary": "Publish", "tags": ["Items"],
                "parameters": [{"in": "path", "name": "id", "required": True},
                               {"in": "query", "name": "view", "example": "public"}],
                "requestBody": {"content": {"application/json": {"example": {"ready": True}}}},
            }}},
        })
        request = result[0]
        self.assertEqual(request["url"], "https://service.example/items/{{id}}")
        self.assertEqual(request["query"], [["view", "public"]])
        self.assertEqual(json.loads(request["body"]), {"ready": True})
