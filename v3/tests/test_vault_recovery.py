"""Verify migration snapshots, portable vault backups, and sync recovery."""

from pathlib import Path
from tempfile import TemporaryDirectory
import sqlite3
import unittest
from zipfile import ZipFile

from highhxapp.local_database import LocalDatabase
from highhxapp.local_sync import LocalSync
from highhxapp.vault_backup import VaultBackup


class VaultRecoveryTests(unittest.TestCase):
    def setUp(self):
        temp = TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.vault = self.root / "notes"
        self.vault.mkdir()

    def test_schema_upgrade_has_valid_backup_history_and_enforces_relations(self):
        filename = self.vault / "ledger.sqlite3"
        v1 = (("CREATE TABLE parent(id INTEGER PRIMARY KEY, name TEXT NOT NULL)",),)
        v2 = v1 + (("CREATE TABLE child(id INTEGER PRIMARY KEY, parent REFERENCES parent(id))",),)
        with LocalDatabase(filename, v1).transaction() as conn:
            conn.execute("INSERT INTO parent VALUES (?,?)", (1, "main"))
        with LocalDatabase(filename, v2).transaction() as conn:
            conn.execute("INSERT INTO child VALUES (?,?)", (1, 1))
        state = LocalDatabase.inspect(filename)
        self.assertEqual(state["schema"], 2)
        self.assertEqual([entry["version"] for entry in state["history"]], [1, 2])
        backup = self.vault / ".highhx-db-migrations" / state["history"][1]["backup"]
        self.assertEqual(LocalDatabase.inspect(backup)["schema"], 1)
        with self.assertRaises(sqlite3.IntegrityError):
            with LocalDatabase(filename, v2).transaction() as conn:
                conn.execute("INSERT INTO child VALUES (?,?)", (2, 2))
        with LocalDatabase(filename, v2).transaction() as conn:
            self.assertEqual(conn.execute("SELECT count(*) FROM child").fetchone()[0], 1)

    def test_vault_backup_round_trip_keeps_notes_attachments_and_sqlite(self):
        (self.vault / "notes").mkdir()
        (self.vault / "_assets").mkdir()
        (self.vault / "notes" / "note.md").write_text("# Vault-owned markdown", encoding="utf-8")
        (self.vault / "_assets" / "fixture.bin").write_bytes(b"portable byte fixture")
        source_db = self.vault / ".highhx-projects.sqlite3"
        with sqlite3.connect(source_db) as conn:
            conn.execute("PRAGMA journal_mode=WAL")
            conn.execute("CREATE TABLE fixture_data (content TEXT)")
            conn.execute("INSERT INTO fixture_data VALUES ('persisted')")
        backup = VaultBackup(self.vault, self.root / "backups", set())
        result = backup.create("manual")
        archive_file = self.root / "backups" / result["name"]
        with ZipFile(archive_file) as archive:
            self.assertIsNone(archive.testzip())
            self.assertFalse(any(name.endswith(("-wal", "-shm")) for name in archive.namelist()))
        copy = Path(backup.restore(result["name"])["dir"])
        self.assertEqual((copy / "notes" / "note.md").read_text(), "# Vault-owned markdown")
        self.assertEqual((copy / "_assets" / "fixture.bin").read_bytes(), b"portable byte fixture")
        with sqlite3.connect(copy / source_db.name) as conn:
            self.assertEqual(conn.execute("SELECT content FROM fixture_data").fetchone()[0], "persisted")

    def test_filesystem_sync_tracks_versions_filters_types_and_recovers_deletions(self):
        peer = self.root / "peer"
        peer.mkdir()
        (self.vault / "_assets").mkdir()
        (self.vault / "_assets" / "excluded.txt").write_text("excluded")
        file = self.vault / "meeting.md"
        file.write_text("initial")
        sync = LocalSync(self.vault)
        configured = sync.action({"action": "configure", "folder": str(peer), "kinds": ["notes"], "deletions": True})
        sync.action({"action": "run"})
        target = peer / file.name
        self.assertEqual(target.read_text(), "initial")
        self.assertFalse((peer / "_assets" / "excluded.txt").exists())
        file.write_text("local edition")
        target.write_text("peer edition")
        state = sync.action({"action": "run"})
        self.assertEqual(state["device"], configured["device"])
        self.assertEqual(state["conflicts"][0]["path"], file.name)
        state = sync.action({"action": "resolve", "path": file.name, "choice": "local"})
        event = state["history"][0]
        self.assertEqual(target.read_text(), "local edition")
        self.assertFalse(state["conflicts"])
        self.assertEqual(event["versions"][0]["path"], file.name)
        recovered = sync.action({"action": "restore", "path": file.name, "copy": event["recovery"], "side": "remote"})
        self.assertEqual((self.vault / recovered["restored"]).read_text(), "peer edition")
        file.unlink()
        state = sync.action({"action": "run"})
        self.assertFalse(target.exists())
        self.assertEqual(state["history"][0]["deletions"], 1)
        self.assertEqual(LocalSync(self.vault).action({"action": "status"})["device"], configured["device"])
