"""Integration and failure recovery coverage for workspace services."""

from concurrent.futures import ThreadPoolExecutor
from contextlib import closing
import errno
from importlib.util import find_spec
import json
import os
from pathlib import Path
import shutil
import socket
import sqlite3
import subprocess
import sys
import tracemalloc
from tempfile import TemporaryDirectory
from threading import Event
import unittest
from unittest.mock import patch
from uuid import uuid4

from highhxapp.background_jobs import BackgroundJobs
from highhxapp.canvas_store import CanvasStore
from highhxapp.code_runner import run_code
from highhxapp.collaboration_crdt import CollaborativeText
from highhxapp.git_workspace import GitWorkspace
from highhxapp.http_transport import HttpTransport
from highhxapp.local_database import LocalDatabase
from highhxapp.local_sync import FileSyncProvider, LocalSync
from highhxapp.lsp_workspace import LanguageWorkspace
from highhxapp.owner_sessions import IDLE, OwnerSessions
from highhxapp.package_registry import PackageRegistry
from highhxapp.search import NoteSearch, SearchError
from highhxapp.share_inbox import ShareInbox
from highhxapp.storage import write_atomic


def fixture_canvas(size):
    return {
        "nodes": [{"id": f"node-{i}", "type": "text", "text": f"Card {i}",
                   "x": i % 50 * 190, "y": i // 50 * 120, "width": 180, "height": 110}
                  for i in range(size)],
        "edges": [{"id": f"edge-{i}", "fromNode": f"node-{i-1}", "toNode": f"node-{i}"}
                  for i in range(1, size)],
    }


class WorkspaceIntegrationTests(unittest.TestCase):
    def setUp(self):
        directory = TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.root = Path(directory.name).resolve()

    def sync_fixture(self):
        source, target = self.root / "source", self.root / "target"
        for vault in (source, target):
            (vault / "Inbox").mkdir(parents=True)
        adapter = LocalSync(source)
        adapter.action({"action": "configure", "folder": str(target), "kinds": ["notes"]})
        return adapter, source / "Inbox" / "one.md", target / "Inbox" / "one.md"

    @unittest.skipUnless(shutil.which("git"), "Git is unavailable")
    def test_git_reads_real_repository_history(self):
        def runner(root, args, timeout):
            result = subprocess.run(["git", *args], cwd=root, capture_output=True, text=True,
                                    timeout=timeout, env={**os.environ, "GIT_CONFIG_NOSYSTEM": "1",
                                                          "GIT_CONFIG_GLOBAL": os.devnull})
            return result.returncode, result.stdout, result.stderr

        workspace = GitWorkspace(self.root, runner, str)
        workspace.checked(["init", "-q"])
        (self.root / "data.txt").write_text("first line\n", encoding="utf-8")
        workspace.checked(["add", "data.txt"])
        workspace.checked(["-c", "user.name=Local Test", "-c", "user.email=test@example.invalid",
                           "-c", "commit.gpgsign=false", "commit", "-qm", "first stored revision"])
        self.assertIn("first stored revision", workspace.action({"action": "graph"})["graph"])
        blame = workspace.action({"action": "blame", "path": "data.txt"})["lines"]
        self.assertEqual(blame[0]["text"], "first line")
        self.assertEqual(blame[0]["author"], "Local Test")

    def test_sync_copies_and_preserves_divergent_versions(self):
        adapter, local, remote = self.sync_fixture()
        local.write_text("base", encoding="utf-8")
        adapter.action({"action": "run"})
        self.assertEqual(remote.read_text(), "base")
        local.write_text("local version", encoding="utf-8")
        remote.write_text("remote version", encoding="utf-8")
        adapter.action({"action": "run"})
        self.assertEqual(local.read_text(), "local version")
        self.assertEqual(remote.read_text(), "remote version")
        self.assertTrue(list(local.parent.glob("*sync conflict*")))

    def test_sync_failure_keeps_base_and_allows_retry(self):
        adapter, local, remote = self.sync_fixture()
        local.write_text("survives failure", encoding="utf-8")
        with patch.object(FileSyncProvider, "copy_from", side_effect=OSError(errno.ENOSPC, "disk full")):
            result = adapter.action({"action": "run"})
        self.assertIn("disk full", json.dumps(result))
        self.assertFalse(remote.exists())
        adapter.action({"action": "run"})
        self.assertEqual(remote.read_text(), local.read_text())

    def test_sync_interruption_before_copy_is_safe_to_resume(self):
        adapter, local, remote = self.sync_fixture()
        local.write_text("resumable", encoding="utf-8")

        def interrupt():
            raise InterruptedError("cancelled")
        with self.assertRaises(InterruptedError):
            adapter.background(interrupt)
        self.assertFalse(remote.exists())
        adapter.action({"action": "run"})
        self.assertEqual(remote.read_text(), "resumable")

    @staticmethod
    def plugin():
        return {"schema": 1, "manifest": {
            "id": "local.word-count", "publisher": "local.developer", "name": "Word count",
            "kind": "plugin", "version": "1.0.0", "permissions": ["note:read"]},
            "commands": [{"id": "count", "label": "Count words", "operation": "word-count", "surfaces": ["menu"]}]}

    def test_plugin_lifecycle_and_permission_validation(self):
        registry = PackageRegistry(self.root, "1.0.0")
        artifact = json.dumps(self.plugin())
        key = {"id": "local.word-count", "version": "1.0.0"}
        registry.action({"action": "import", "envelope": {"artifact": artifact}})
        plan = registry.action({"action": "plan", **key})
        registry.action({"action": "install", **key, "approved": {key["id"]: plan[0]["sha256"]}})
        registry.action({"action": "enabled", **key, "enabled": True})
        self.assertTrue(registry.action({"action": "catalog"})[0]["installed"]["enabled"])
        registry.action({"action": "uninstall", **key})
        self.assertIsNone(registry.action({"action": "catalog"})[0]["installed"])
        package = self.plugin()
        package["manifest"]["permissions"] = []
        with self.assertRaises(ValueError):
            registry.action({"action": "import", "envelope": {"artifact": json.dumps(package)}})

    @unittest.skipUnless(shutil.which("clangd"), "clangd is unavailable")
    def test_clangd_reports_real_document_symbols(self):
        workspace = LanguageWorkspace()
        self.addCleanup(workspace.shutdown)
        env = os.environ.copy()
        filename = self.root / "main.c"
        source = "int actual_function(void) { return 42; }\n"
        filename.write_text(source, encoding="utf-8")
        capabilities = workspace.action(self.root, env, {"action": "start", "language": "c"})
        self.assertTrue(capabilities["documentSymbolProvider"])
        outline = workspace.action(self.root, env, {
            "action": "outline", "language": "c", "path": str(filename), "text": source})
        self.assertIn("actual_function", json.dumps(outline))

    @unittest.skipUnless(shutil.which("clangd"), "clangd is unavailable")
    def test_clangd_protocol_features_and_restart(self):
        workspace = LanguageWorkspace()
        self.addCleanup(workspace.shutdown)
        env = {**os.environ, "XDG_CACHE_HOME": str(self.root)}
        source = "int add(int value) {return value+1;}\nint main(void){return add(41); }\n"
        filename = self.root / "sample.c"
        filename.write_text(source, encoding="utf-8")

        def action(name, **payload):
            return workspace.action(self.root, env, {"action": name, "language": "c",
                                    "path": str(filename), "text": source, **payload})

        discovery = next(item for item in action("discover") if item["key"] == "c")
        self.assertTrue(discovery["installed"])
        self.assertIn("clangd", discovery["install"])
        self.assertTrue(action("start")["hoverProvider"])
        coordinate = {"line": 1, "character": 24}
        self.assertGreater(action("sync")["version"], 0)
        self.assertIn("add", json.dumps(action("hover", position=coordinate)))
        definitions = action("definition", position=coordinate)
        self.assertEqual(definitions[0]["range"]["start"]["line"], 0)
        self.assertEqual(len(action("references", position=coordinate)), 2)
        result = action("rename", position=coordinate, newName="increment")
        self.assertIn("increment", json.dumps(result))
        self.assertTrue(action("format"))
        self.assertTrue(action("semantic")["data"])
        self.assertTrue(action("restart")["documentSymbolProvider"])
        self.assertIn("main", json.dumps(action("outline")))
        self.assertTrue(action("stop")["stopped"])
        with self.assertRaisesRegex(ValueError, "offline"):
            action("outline")

    def test_missing_lsp_tool_and_failed_process(self):
        with self.assertRaisesRegex(ValueError, "Language server not found"):
            LanguageWorkspace().action(self.root, os.environ.copy(),
                {"action": "start", "language": "c", "command": [str(self.root / "missing")]})
        result = run_code("python", "import sys; print('failure', file=sys.stderr); sys.exit(7)")
        self.assertEqual(result["code"], 7)
        self.assertIn("failure", result["err"])

    def test_index_rebuild_and_large_ranked_pages(self):
        inbox = self.root / "Inbox"
        inbox.mkdir()
        for i in range(2000):
            (inbox / f"item-{i:04}.md").write_text(f"# Reference {i}\n\nCommon catalog term", encoding="utf-8")
        index = NoteSearch(self.root)
        page = index.search("catalog", limit=31)
        following = index.search("catalog", offset=31)
        self.assertEqual(len(page), 31)
        self.assertEqual(len(following), 30)
        self.assertFalse({row["path"] for row in page} & {row["path"] for row in following})
        index.database.write_bytes(b"damaged database")
        with self.assertRaises(SearchError):
            index.search("catalog")
        index.rebuild()
        self.assertEqual(index.check(), 2000)

    def test_large_note_remains_portable(self):
        path = self.root / "large.md"
        markdown = "# Large note\n" + ("A large note line.\n" * 100_000) + "\nuniquephrase"
        write_atomic(path, markdown)
        self.assertEqual(path.read_text(encoding="utf-8"), markdown)
        self.assertEqual(NoteSearch(self.root).search("uniquephrase")[0]["path"], path.name)

    def test_large_canvas_stale_save_does_not_drop_user_changes(self):
        service = CanvasStore(self.root)
        original = service.create("Scale", fixture_canvas(2500))
        first = service.load(original["name"])
        second = service.load(original["name"])
        first["document"]["nodes"][0]["text"] = "first editor"
        service.save(first["name"], first["revision"], first["document"])
        second["document"]["nodes"][0]["text"] = "stale editor"
        with self.assertRaises(ValueError):
            service.save(second["name"], second["revision"], second["document"])
        self.assertEqual(service.load(first["name"])["document"]["nodes"][0]["text"], "first editor")

    def test_child_exit_during_atomic_write_preserves_prior_file(self):
        target = self.root / "work.md"
        target.write_text("last committed")
        code = "import os,sys; from pathlib import Path; from highhxapp.storage import write_atomic; os.replace=lambda *a: os._exit(9); write_atomic(Path(sys.argv[1]),'pending')"
        command = subprocess.run([sys.executable, "-c", code, str(target)], check=False, timeout=10)
        self.assertEqual(command.returncode, 9)
        self.assertEqual(target.read_text(), "last committed")

    def test_full_disk_preserves_prior_file_and_removes_partial(self):
        path = self.root / "note.md"
        path.write_text("original")
        with patch("highhxapp.storage.os.fsync", side_effect=OSError(errno.ENOSPC, "disk full")):
            with self.assertRaises(OSError) as failure:
                write_atomic(path, "new revision")
        self.assertEqual(failure.exception.errno, errno.ENOSPC)
        self.assertEqual(path.read_text(), "original")
        self.assertEqual(list(self.root.iterdir()), [path])

    def test_failed_versioned_migration_rolls_back_schema_and_takes_backup(self):
        path = self.root / "test.sqlite"
        original = (("CREATE TABLE records (name TEXT NOT NULL)",),)
        with LocalDatabase(path, original).transaction() as db:
            db.execute("INSERT INTO records VALUES (?)", ("persisted",))
        invalid = original + (("CREATE TABLE new_feature (n INTEGER)", "INVALID SQL"),)
        with self.assertRaises(sqlite3.Error):
            with LocalDatabase(path, invalid).transaction():
                self.fail("invalid migration entered the transaction body")
        with closing(sqlite3.connect(path)) as db:
            self.assertEqual(db.execute("PRAGMA user_version").fetchone()[0], 1)
            self.assertIsNone(db.execute("SELECT name FROM sqlite_schema WHERE name='new_feature'").fetchone())
            self.assertEqual(db.execute("SELECT name FROM records").fetchone()[0], "persisted")
        self.assertTrue(list((self.root / ".highhx-db-migrations").glob("*.sqlite3")))

    def test_queue_recovers_running_job_when_reopened(self):
        called = Event()
        def execute(context, payload):
            context.checkpoint()
            called.set()
            return payload
        handlers = {"test": execute}
        first = BackgroundJobs(self.root, handlers, self.fail)
        first.enqueue("test", {}, 0, 2)
        self.assertIsNotNone(first.take())
        reopened = BackgroundJobs(self.root, handlers, self.fail)
        self.addCleanup(reopened.close)
        reopened.start()
        self.assertTrue(called.wait(5))

    def test_attachment_sync_memory_is_bounded_by_stream_chunks(self):
        source, dest = self.root / "source", self.root / "dest"
        for vault in (source, dest):
            (vault / "_assets").mkdir(parents=True)
        path = "_assets/payload.bin"
        with (source / path).open("wb") as file:
            for _ in range(24):
                file.write(b"x" * (1024 * 1024))
        left, right = FileSyncProvider(source), FileSyncProvider(dest)
        digest = left.fingerprint(path)
        tracemalloc.start()
        try:
            right.copy_from(left, path, digest, path, None)
            _, peak = tracemalloc.get_traced_memory()
        finally:
            tracemalloc.stop()
        self.assertEqual(right.fingerprint(path), digest)
        self.assertLess(peak, 8 * 1024 * 1024)

    def test_request_disconnect_cleans_active_transport(self):
        transport = HttpTransport()
        with socket.socket() as listener:
            try:
                listener.bind(("127.0.0.1", 0))
            except PermissionError:
                self.skipTest("Loopback binding is forbidden")
            listener.listen()
            def disconnect():
                connection, _ = listener.accept()
                with connection:
                    connection.recv(2048)
            with ThreadPoolExecutor(max_workers=1) as pool:
                worker = pool.submit(disconnect)
                url = f"http://127.0.0.1:{listener.getsockname()[1]}/"
                with self.assertRaisesRegex(ValueError, "HTTP connection failed"):
                    transport.send("owner", "request", {"url": url}, {})
                worker.result(timeout=3)
        self.assertFalse(transport.active)

    def test_session_expires_and_rejects_reuse(self):
        sessions = OwnerSessions()
        with patch("highhxapp.owner_sessions.monotonic", return_value=0):
            cookie = sessions.issuer()
            self.assertTrue(sessions.accept(cookie, "legacy"))
        with patch("highhxapp.owner_sessions.monotonic", return_value=IDLE + 1):
            self.assertFalse(sessions.accept(cookie, "legacy"))
            self.assertFalse(sessions.accept(cookie, "legacy"))

    def test_duplicate_share_delivery_is_idempotent(self):
        inbox = ShareInbox()
        identity = str(uuid4())
        with ThreadPoolExecutor(max_workers=5) as pool:
            results = list(pool.map(lambda _: inbox.save(self.root, {"id": identity, "text": "shared"}), range(20)))
        self.assertEqual(len({result["path"] for result in results}), 1)
        self.assertEqual((self.root / results[0]["path"]).read_text(), "shared")

    @unittest.skipUnless(find_spec("pycrdt"), "pycrdt is unavailable")
    def test_collaboration_out_of_order_duplicates_and_reconnect(self):
        crdt = CollaborativeText()
        base = crdt.initial("middle")
        first, _ = crdt.merge(base, base, "left middle")
        second, _ = crdt.merge(base, base, "middle right")
        doc_one, text_one = crdt.load(base)
        for update in (first, second, first):
            doc_one.apply_update(update)
        doc_two, text_two = crdt.load(base)
        for update in (second, first, second):
            doc_two.apply_update(update)
        self.assertEqual(str(text_one), "left middle right")
        self.assertEqual(str(text_two), str(text_one))
        _, reconnected = crdt.load(doc_two.get_update())
        self.assertEqual(str(reconnected), str(text_one))
