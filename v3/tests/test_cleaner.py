"""Isolated cleaner checks. No real Trash, user login settings, or processes are altered."""
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
from time import time
import unittest
from unittest.mock import Mock, patch

from highhxapp.cleaner import Cleaner
from highhxapp.cleaner_apps import app_action, stop_tool
from highhxapp.disk_inventory import scan_disk


@unittest.skipUnless(sys.platform == "darwin", "macOS cleanup adapter")
class CleanerReview(unittest.TestCase):
    def setUp(self):
        tmp = TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name).resolve()
        self.enterContext(patch.object(Path, "home", return_value=self.home))
        self.enterContext(patch("highhxapp.disk_inventory.temporary_root", return_value=None))
        self.folder = self.home / "Downloads"
        self.folder.mkdir()
        self.trash = self.home / ".Trash"
        self.trash.mkdir()
        self.file = self.folder / "item"
        self.file.write_text("sample")
        self.service = Cleaner(self.home / "cleaner", Mock())
        scan_disk(self.folder, hidden=False, duplicates=False, excludes=(), context=Mock(),
                  on_samples=lambda root, samples: self.service.remember("scan", root, samples))
        self.selection = {"id": "scan", "paths": ["item"], "confirm": True, "due": time()+120}

    def test_approved_schedule_skips_changed_file_and_survives_restart(self):
        with self.assertRaises(ValueError):
            self.service.submit(dict(self.selection, confirm=False))
        self.assertEqual(self.service.page({"id":"scan"})["total"], 1)
        self.service.submit(self.selection)
        self.file.write_text("different")
        restarted = Cleaner(self.service.directory, Mock())
        with patch("highhxapp.cleaner.time", return_value=time()+180), patch("highhxapp.cleaner.native_trash") as move:
            restarted.run_due()
            move.assert_not_called()
        self.assertEqual(restarted.action({"action":"history"})[0]["state"], "review required")
        self.assertEqual(self.file.read_text(), "different")

    def test_cancel_schedule(self):
        self.service.submit(self.selection)
        row = self.service.action({"action":"history"})[0]
        self.service.action({"action":"cancel", "id":row["id"], "confirm":True})
        with patch("highhxapp.cleaner.time", return_value=time()+180), patch("highhxapp.cleaner.native_trash") as move:
            self.service.run_due()
            move.assert_not_called()
        self.assertTrue(self.file.exists())

    def test_exclusive_recovery(self):
        key = self.service.record(self.file, self.file.stat())
        source = self.trash / "item 2"
        self.file.rename(source)
        self.service.update(key, "trashed", destination=str(source))
        self.file.write_text("replacement")
        restore = {"action":"restore", "confirm":True, "id":key}
        with self.assertRaises(OSError):
            self.service.action(restore)
        self.assertEqual(self.file.read_text(), "replacement")
        self.file.rename(self.folder / "different")
        self.service.action(restore)
        self.assertEqual(self.file.read_text(), "sample")

    def test_process_and_application_rejections(self):
        with self.assertRaises(ValueError):
            app_action(self.service, {"action":"uninstall", "path":"/System/Applications/Calendar.app", "confirm":True})
        with patch("highhxapp.cleaner_apps.background_tools", return_value=[]), patch.object(os, "kill") as kill:
            with self.assertRaises(ValueError):
                stop_tool({"confirm":True, "token":"expired", "path":"/bin/example"})
            kill.assert_not_called()
