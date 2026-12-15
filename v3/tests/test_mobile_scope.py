"""Verify mobile vault authorization, conflicts, and attachment boundaries."""

from base64 import b64encode
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from uuid import uuid4

from test_workspace import runtime
from highhxapp.mobile_workspace import MobileVault


class MobileScopeTests(unittest.TestCase):
    def setUp(self):
        folder = TemporaryDirectory(prefix="mobile-fixture-", dir=runtime.ROOT)
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.token = uuid4().hex + uuid4().hex
        self.mobile = MobileVault(runtime.ROOT, self.root.name, self.token)

    def test_bearer_creation_browsing_save_conflicts_and_attachment_access(self):
        self.assertTrue(self.mobile.authorized(f"Bearer {self.token}"))
        self.assertFalse(self.mobile.authorized(f"Basic {self.token}"))
        self.assertFalse(self.mobile.authorized("Bearer " + uuid4().hex))
        created = self.mobile.action({"action": "new", "title": "Field notes", "key": uuid4().hex})
        self.assertEqual([item["path"] for item in self.mobile.action({"action": "list"})["notes"]], [created["path"]])
        base = {"path": created["path"], "revision": created["revision"]}
        saved = self.mobile.action({"action": "save", **base, "content": "# Updated from phone"})
        stale = self.mobile.action({"action": "save", **base, "content": "Unmerged edit"})
        self.assertTrue(stale["conflict"])
        self.assertEqual(stale["content"], saved["content"])
        attachment = b64encode(b"mobile attachment\n").decode()
        attached = self.mobile.action({"action": "attach", "path": created["path"], "revision": saved["revision"],
                                       "name": "receipt.txt", "data": attachment})
        filename = attached["content"].split("_assets/", 1)[1].split(")", 1)[0]
        self.addCleanup((runtime.ASSETS / filename).unlink, missing_ok=True)
        downloaded = self.mobile.action({"action": "attachment", "path": created["path"], "name": filename})
        self.assertEqual(downloaded["data"], attachment)
        with self.assertRaisesRegex(ValueError, "outside"):
            self.mobile.action({"action": "attachment", "path": created["path"], "name": "unlinked.txt"})

    @unittest.skipUnless(hasattr(Path, "symlink_to"), "symlinks are unavailable")
    def test_mobile_create_rejects_symlink_at_destination(self):
        key = uuid4().hex
        target = runtime.ROOT / "fixture-outside-mobile.md"
        target.write_text("unshared", encoding="utf-8")
        self.addCleanup(target.unlink, missing_ok=True)
        link = self.root / ("Field notes - " + key[:12] + ".md")
        try:
            link.symlink_to(target)
        except OSError as exc:
            self.skipTest(str(exc))
        with self.assertRaisesRegex(ValueError, "regular vault file"):
            self.mobile.action({"action": "new", "title": "Field notes", "key": key})
        self.assertEqual(target.read_text(), "unshared")
