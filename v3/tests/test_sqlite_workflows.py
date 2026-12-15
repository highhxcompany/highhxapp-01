"""Verify SQLite discovery, execution and recoverable record transactions."""

from contextlib import closing
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Event
import sqlite3
import unittest

from highhxapp.sqlite_explorer import SQLiteExplorer
from highhxapp.sqlite_mutations import SQLiteMutations


class SQLiteWorkflows(unittest.TestCase):
    def setUp(self):
        fixture = TemporaryDirectory()
        self.addCleanup(fixture.cleanup)
        self.root = Path(fixture.name).resolve()
        self.relative = "Application.sqlite3"
        with closing(sqlite3.connect(self.root / self.relative)) as db, db:
            db.execute("PRAGMA foreign_keys = ON")
            db.execute("CREATE TABLE parent (id INTEGER PRIMARY KEY)")
            db.execute("INSERT INTO parent VALUES (1)")
            db.execute("CREATE TABLE child (id INTEGER PRIMARY KEY, parent_id INTEGER REFERENCES parent(id), title TEXT)")
            db.execute("CREATE INDEX lookup_title ON child(title)")
            db.executemany("INSERT INTO child VALUES (?,1,?)", [(i, f"entry {i}") for i in range(1, 151)])
        self.reader = SQLiteExplorer(self.root)
        self.writer = SQLiteMutations(self.root)

    def test_schema_columns_indexes_references_and_query_plans(self):
        self.assertIn(self.relative, self.reader.files())
        self.assertEqual([row["name"] for row in self.reader.schema(self.relative)], ["child", "parent"])
        description = self.reader.describe(self.relative, "child")
        self.assertEqual([row["name"] for row in description["columns"]], ["id", "parent_id", "title"])
        self.assertEqual(description["indexes"][0]["name"], "lookup_title")
        self.assertEqual(description["foreignKeys"][0]["table"], "parent")
        self.assertEqual(self.writer.relationships(self.relative)["links"][0]["from"], "parent_id")
        plan = self.reader.query(self.relative, "EXPLAIN QUERY PLAN SELECT * FROM child WHERE title = 'entry 1'")
        self.assertIn("lookup_title", str(plan["rows"]))

    def test_read_only_limits_pagination_and_cancellation(self):
        query = "SELECT id FROM child ORDER BY id"
        initial = self.reader.query(self.relative, query)
        self.assertTrue(initial["more"])
        next_page = self.reader.query(self.relative, query, initial["pageSize"])
        self.assertEqual(next_page["rows"][0], [initial["pageSize"] + 1])
        with self.assertRaisesRegex(ValueError, "not authorized"):
            self.reader.query(self.relative, "DELETE FROM child")
        signal = Event()
        signal.set()
        with self.assertRaisesRegex(ValueError, "cancelled"):
            self.reader.query(self.relative, "SELECT sum(a.id+b.id) FROM child AS a CROSS JOIN child AS b", cancelled=signal)
        self.assertEqual(self.reader.query(self.relative, "SELECT count(*) FROM child")["rows"], [[150]])

    def test_edits_confirm_rollback_foreign_keys_and_backup_import(self):
        original = {"id": 1, "parent_id": 1, "title": "entry 1"}
        update = {"kind": "update", "original": original, "values": {"title": "Changed's text"}}
        with self.assertRaisesRegex(ValueError, "Confirm"):
            self.writer.mutate(self.relative, "child", [update], False)
        self.assertEqual(self.writer.mutate(self.relative, "child", [update], True)["count"], 1)
        first = {"kind": "insert", "values": {"id": 151, "parent_id": 1, "title": "will roll back"}}
        conflict = {"kind": "update", "original": {"id": 1, "parent_id": 1, "title": "stale"},
                    "values": {"title": "should not persist"}}
        with self.assertRaisesRegex(ValueError, "changed on disk"):
            self.writer.mutate(self.relative, "child", [first, conflict], True)
        import_data = "id,parent_id,title\n151,1,Imported CSV\n"
        self.writer.import_csv(self.relative, "child", import_data, True)
        artifact = self.writer.backup(self.relative)
        restored = self.writer.import_database("Recovered.db", artifact["base64"])["file"]
        result = self.reader.query(restored, "SELECT title FROM child WHERE id IN (1,151) ORDER BY id")
        self.assertEqual(result["rows"], [["Changed's text"], ["Imported CSV"]])
