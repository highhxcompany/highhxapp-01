"""Exercise real HTTP handlers over byte streams with an isolated fixture vault."""

from concurrent.futures import ThreadPoolExecutor
from http.client import HTTPResponse
from io import BytesIO
import json
import os
from pathlib import Path
import tempfile
import unittest
from urllib.parse import quote, urlencode

VAULT = tempfile.TemporaryDirectory()
os.environ["NOTES_DIR"] = VAULT.name
os.environ.pop("JOT_TOKEN", None)

from highhxapp import runtime  # noqa: E402
from highhxapp.search import NoteSearch, SearchError  # noqa: E402


class MemoryConnection:
    def __init__(self, request: bytes) -> None:
        self.input = BytesIO(request)
        self.output = BytesIO()
        self.reading_response = False

    def makefile(self, mode: str, *args):
        return BytesIO(self.output.getvalue()) if self.reading_response else self.input

    def sendall(self, data: bytes) -> None:
        self.output.write(data)


def request(method, path, body=None, *, cookie=True, handler=runtime.H, **headers):
    actual_headers = {"Host": "127.0.0.1:8765", **headers}
    if cookie:
        actual_headers["Cookie"] = "jot=" + runtime.TOKEN
    if body is not None:
        body = body if isinstance(body, bytes) else json.dumps(body).encode()
        actual_headers.update({"X-Notes": "1", "Content-Length": str(len(body))})
    raw = "\r\n".join([f"{method} {path} HTTP/1.1",
                       *(f"{name}: {value}" for name, value in actual_headers.items()),
                       "", ""]).encode() + (body or b"")
    connection = MemoryConnection(raw)
    handler(connection, ("127.0.0.1", 12345), None)
    connection.reading_response = True
    with HTTPResponse(connection) as response:
        response.begin()
        return response.status, dict(response.headers), response.read()


class HTTPIntegration(unittest.TestCase):
    def test_ping_bootstrap_and_page(self):
        self.assertEqual(request("GET", "/api/ping", cookie=False)[0], 200)
        self.assertEqual(request("GET", "/", cookie=False)[0], 403)
        status, headers, _ = request("GET", "/?jt=" + runtime.TOKEN, cookie=False)
        self.assertEqual(status, 302)
        self.assertIn("HttpOnly; SameSite=Strict", headers["Set-Cookie"])
        status, headers, body = request("GET", "/")
        self.assertEqual(status, 200)
        self.assertIn("frame-ancestors", headers["Content-Security-Policy"])
        self.assertIn(b"function switcher(options = {})", body)
        self.assertEqual(request("GET", "/quick")[0], 200)

    def test_note_round_trip_history_and_search(self):
        status, _, body = request("POST", "/api/new_note", {"folder": "Inbox"})
        self.assertEqual(status, 200, body)
        path = json.loads(body)["path"]
        for body in ["Regression sample\nOriginal cobalt note",
                     "Regression sample\nRevised cobalt note"]:
            status, _, result = request("POST", "/api/save", {"path": path, "content": body})
            self.assertEqual(status, 200, result)
            path = json.loads(result)["path"]
        options = "?" + urlencode({"path": path})
        self.assertIn(b"Revised cobalt note", request("GET", "/api/note" + options)[2])
        self.assertTrue(json.loads(request("GET", "/api/history" + options)[2])["items"])
        status, _, result = request("GET", "/api/search?q=cobalt")
        self.assertEqual(status, 200, result)
        match = next(item for item in json.loads(result)["items"] if item["path"] == path)
        self.assertIn("Revised cobalt note", match["snippet"])
        self.assertEqual(request("POST", "/api/delete_note", {"path": path})[0], 200)

    def test_legacy_note_todos_appear_and_can_be_completed(self):
        filename = runtime.ROOT / "Inbox" / "Task regression.md"
        filename.write_text("# Task regression\n\n- [ ] Review release @tomorrow 9am\n", encoding="utf-8")
        self.addCleanup(filename.unlink, missing_ok=True)
        status, _, body = request("GET", "/api/briefing")
        self.assertEqual(status, 200, body)
        task = next(item for item in json.loads(body)["tasks"] if item["path"] == "Inbox/Task regression.md")
        self.assertEqual(task["text"], "Review release")
        self.assertIsNotNone(task["due"])
        status, _, body = request("POST", "/api/task_done", {"path": task["path"], "raw": task["raw"]})
        self.assertEqual(status, 200, body)
        self.assertIn("- [x] Review release", filename.read_text(encoding="utf-8"))

    def test_csv_attachment_and_range(self):
        status, _, body = request("POST", "/api/upload?name=fixture.csv", b"name,count\nfoo,4\n")
        self.assertEqual(status, 200, body)
        name = quote(json.loads(body)["name"])
        self.assertIn(b"foo", request("GET", "/api/sheet?name=" + name)[2])
        status, headers, body = request("GET", "/asset/" + name, Range="bytes=0-3")
        self.assertEqual((status, body), (206, b"name"))
        self.assertEqual(headers["Content-Disposition"], "attachment")


    def test_csv_conversion_uses_real_files(self):
        from highhxapp.conversion import conv_run

        with tempfile.TemporaryDirectory() as directory:
            source = Path(directory) / "fixture.csv"
            target = source.with_suffix(".json")
            source.write_text("Title,Count\nFixture,42\n", encoding="utf-8")
            conv_run("csv2json", str(source), str(target), "json", "csv")
            self.assertEqual(json.loads(target.read_text()), [{"Title": "Fixture", "Count": "42"}])


class SecurityIntegration(unittest.TestCase):
    def test_privileged_requests_require_session_and_same_origin(self):
        self.assertEqual(request("POST", "/api/quick", {"text": "example"}, cookie=False)[0], 403)
        self.assertEqual(request("POST", "/api/quick", {"text": "example"},
                                 Origin="https://example.invalid")[0], 403)
        self.assertEqual(request("GET", "/api/ping", Host="localhost:invalid")[0], 403)
        self.assertEqual(request("POST", "/api/quick")[0], 403)
        self.assertEqual(request("POST", "/api/quick",
                                 **{"X-Notes": "1", "Content-Length": str(33 * 1024 * 1024)})[0], 413)
        self.assertEqual(request("POST", "/api/quick", b"[]")[0], 400)
        self.assertEqual(request("POST", "/api/quick", {"text": "Local quick note"},
                                 Origin="http://127.0.0.1:8765")[0], 200)

    def test_opaque_owner_session_is_revocable(self):
        status, headers, _ = request("GET", "/?jt=" + runtime.TOKEN, cookie=False)
        self.assertEqual(status, 302)
        cookie = headers["Set-Cookie"].split(";", 1)[0]
        self.assertNotEqual(cookie, "jot=" + runtime.TOKEN)
        self.assertEqual(request("GET", "/", cookie=False, Cookie=cookie)[0], 200)
        status, headers, _ = request("POST", "/api/end_session", {}, cookie=False, Cookie=cookie)
        self.assertEqual(status, 200)
        self.assertIn("Max-Age=0", headers["Set-Cookie"])
        self.assertEqual(request("GET", "/", cookie=False, Cookie=cookie)[0], 403)

    def test_private_paths_and_attachment_symlinks(self):
        private = runtime.ROOT / ".fixture.txt"
        private.write_text("private")
        self.assertEqual(request("GET", "/api/note?path=.fixture.txt")[0], 400)
        self.assertEqual(request("GET", "/api/note?path=../other.md")[0], 400)
        self.assertEqual(request("POST", "/api/delete_note", {"path": private.name})[0], 400)
        self.assertEqual(private.read_text(), "private")
        runtime.ASSETS.mkdir(exist_ok=True)
        link = runtime.ASSETS / "fixture-secret.txt"
        link.symlink_to(private)
        self.addCleanup(link.unlink)
        self.assertEqual(request("GET", "/asset/" + link.name)[0], 404)

    def test_viewer_cannot_access_owner_tools(self):
        class Viewer(runtime.RH):
            def host_ok(self):
                self.role = "view"
                return True

        for path in ["/api/search?q=cobalt", "/api/diagnostics", "/api/plugins"]:
            self.assertEqual(request("GET", path, handler=Viewer)[0], 403)
        self.assertEqual(request("POST", "/api/term_open", {}, handler=Viewer)[0], 403)


class SearchIntegration(unittest.TestCase):
    def test_nested_search_rename_and_rebuild(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            nested = root / "Project" / "Design"
            nested.mkdir(parents=True)
            file = nested / "Release plan.md"
            file.write_text("# Milestone\n\nQuarterly release plan #team/design\n"
                            '<!--jot {"owner":"Matilda"}-->', encoding="utf-8")
            index = NoteSearch(root)
            for query in ["quar", '"release plan"', "quarterly AND milestone",
                          "headings:milestone", "tags:design", "metadata:matilda"]:
                with self.subTest(query=query):
                    self.assertEqual(len(index.search(query, "Project")), 1)
            self.assertEqual(index.search("quar", "Other"), [])
            self.assertEqual(index.database.stat().st_mode & 0o777, 0o600)
            renamed = file.with_name("Renamed.md")
            file.rename(renamed)
            self.assertEqual(index.search("quar")[0]["title"], "Renamed")
            renamed.unlink()
            self.assertEqual(index.search("quar"), [])
            self.assertEqual(index.search("", rebuild=True), [])
            with self.assertRaises(SearchError):
                index.search('"unterminated')

    def test_title_match_precedes_body_match(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "Orchid.md").write_text("Planning details.")
            (root / "Other.md").write_text("Planning orchid.")
            index = NoteSearch(root)
            self.assertEqual([item["title"] for item in index.search("orchid")],
                             ["Orchid", "Other"])

    def test_concurrent_requests_share_consistent_index(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "Project.md").write_text("unique fixture")
            with ThreadPoolExecutor(max_workers=4) as pool:
                results = list(pool.map(lambda _: NoteSearch(root).search("unique"), range(12)))
            self.assertEqual(len(results[0]), 1)
            self.assertTrue(all(result == results[0] for result in results))

    def test_atomic_replace_keeps_existing_mode(self):
        from highhxapp.storage import write_atomic

        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "data.md"
            path.write_text("before")
            path.chmod(0o640)
            write_atomic(path, "after")
            self.assertEqual(path.read_text(), "after")
            self.assertEqual(path.stat().st_mode & 0o777, 0o640)
            self.assertEqual(list(path.parent.iterdir()), [path])


if __name__ == "__main__":
    unittest.main()
