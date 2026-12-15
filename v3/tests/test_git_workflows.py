"""Round-trip owner Git endpoints against an isolated real repository."""

import json
import os
import shutil
import subprocess
from tempfile import TemporaryDirectory
from pathlib import Path
import unittest

from test_workspace import request, runtime


@unittest.skipUnless(shutil.which("git"), "Git is unavailable")
class GitWorkflow(unittest.TestCase):
    def setUp(self):
        scratch = TemporaryDirectory(dir=runtime.ROOT)
        self.addCleanup(scratch.cleanup)
        self.repo = Path(scratch.name).resolve()
        self.api("git_init")
        self.git("config", "user.name", "Local Verification")
        self.git("config", "user.email", "test@example.invalid")
        self.git("config", "commit.gpgsign", "false")

    def api(self, destination, **payload):
        code, _, body = request("POST", "/api/" + destination, {"root": str(self.repo), **payload})
        self.assertEqual(code, 200, body)
        return json.loads(body)

    def git(self, *args):
        return subprocess.check_output(["git", "-C", str(self.repo), *args], text=True, timeout=10,
                                       stderr=subprocess.PIPE).strip()

    def test_unborn_status_literal_stage_unstage_and_rename(self):
        old = self.repo / ("file [draft] name.txt" if os.name == "nt" else "file -> with a colon: [draft].txt")
        other = self.repo / "other.txt"
        old.write_text("version one\n", encoding="utf-8")
        other.write_text("unrelated\n", encoding="utf-8")
        before = self.api("git_status")
        self.assertTrue(before["repo"])
        self.assertTrue(before["branch"])
        self.assertIn(old.name, [item["p"] for item in before["files"]])
        self.api("git_do", op="stage", paths=[old.name])
        self.assertEqual(self.git("diff", "--cached", "--name-only"), old.name)
        self.api("git_do", op="unstage", paths=[old.name])
        self.assertEqual(self.git("ls-files"), "")
        self.assertTrue(old.exists())
        self.api("git_do", op="stage", paths=[old.name])
        self.api("git_do", op="commit", msg="Create the first revision")
        new = self.repo / "renamed file.txt"
        self.git("mv", "--", old.name, new.name)
        files = self.api("git_status")["files"]
        self.assertIn({"p": new.name, "x": "R", "y": " "}, files)
        self.assertNotIn(old.name, [item["p"] for item in files])

    def test_branches_history_compare_blame_tag_and_confirmation(self):
        record = self.repo / "data.txt"
        record.write_text("First\n", encoding="utf-8")
        self.api("git_do", op="stage", paths=[record.name])
        self.api("git_do", op="commit", msg="First revision")
        initial = self.api("git_status")["branch"]
        self.api("git_do", op="branch_new", branch="fixture/changes")
        self.assertIn("fixture/changes", self.api("git_branches")["branches"])
        record.write_text("Second\n", encoding="utf-8")
        diff = self.api("git_workspace", action="pair", path=record.name)
        self.assertEqual(diff, {"before": "First\n", "after": "Second\n"})
        self.api("git_do", op="stage", paths=[record.name])
        self.api("git_do", op="commit", msg="Second revision")
        self.api("git_workspace", action="tag_create", name="v1.0.0", revision="HEAD")
        self.assertEqual(self.api("git_workspace", action="tags")["tags"][0][0], "v1.0.0")
        self.assertEqual(self.api("git_workspace", action="blame", path=record.name)["lines"][0]["text"], "Second")
        self.assertEqual(len(self.api("git_workspace", action="history", path=record.name)["items"]), 2)
        self.assertIn("Second revision", self.api("git_workspace", action="graph")["graph"])
        self.assertIn(record.name, self.api("git_workspace", action="compare", left=initial,
                                            right="fixture/changes")["changes"])
        self.api("git_do", op="checkout", branch=initial)
        refused, _, _ = request("POST", "/api/git_workspace", {"root": str(self.repo),
                              "action": "merge", "revision": "fixture/changes"})
        self.assertEqual(refused, 400)
        self.api("git_workspace", action="merge", revision="fixture/changes", confirmed=True)
        self.assertEqual(record.read_text(), "Second\n")
