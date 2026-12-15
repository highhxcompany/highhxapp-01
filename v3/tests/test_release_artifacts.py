"""Verify package integrity and use real OpenSSL signatures with throwaway keys."""

from hashlib import sha256
from io import BytesIO
import json
import os
from pathlib import Path
import platform
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
import tarfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from highhxapp.release_update import SWAP, SignedRelease, extract_bundle


class ReleaseVerification(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.work = Path(temporary.name)

    def run_release(self, *args):
        subprocess.run([sys.executable, "scripts/release.py", "--output", str(self.work), *args],
                       capture_output=True, check=True, timeout=30)

    def test_portable_archives_include_entrypoints_assets_and_valid_hashes(self):
        self.run_release("--portable", "linux", "--portable", "windows")
        data = json.loads((self.work / "release-unsigned.json").read_text())
        self.assertEqual(data["product"], "HIGHHXAPP")
        self.assertEqual(set(data["artifacts"]), {"linux", "windows"})
        entries = data["artifacts"]
        for target, row in entries.items():
            artifact = self.work / row["path"]
            self.assertEqual(artifact.stat().st_size, row["bytes"])
            self.assertEqual(sha256(artifact.read_bytes()).hexdigest(), row["sha256"])
            self.assertTrue(artifact.with_name(artifact.name + ".sha256").read_text().startswith(row["sha256"]))
            prefix = f"HIGHHXAPP-{data['version']}/"
            if target == "linux":
                with tarfile.open(artifact, "r:gz") as tar:
                    launcher = tar.getmember(prefix + "highhxapp-launch")
                    self.assertTrue(launcher.mode & 0o111)
                    self.assertIn(prefix + "highhxapp/frontend/index-head.html", tar.getnames())
                    self.assertIn(prefix + "app.py", tar.getnames())
            else:
                with ZipFile(artifact) as archive:
                    self.assertIsNone(archive.testzip())
                    self.assertIn(prefix + "HIGHHXAPP.cmd", archive.namelist())
                    self.assertIn(prefix + "highhxapp/frontend/index-head.html", archive.namelist())
                    self.assertIn(prefix + "app.py", archive.namelist())

    @unittest.skipUnless(shutil.which("openssl"), "OpenSSL is unavailable")
    def test_manifest_verifies_signature_origin_size_and_digest(self):
        key = self.work / "fixture.pem"
        subprocess.run(["openssl", "genrsa", "-out", str(key), "2048"], check=True, capture_output=True, timeout=15)
        public = subprocess.check_output(["openssl", "pkey", "-in", str(key), "-pubout"], timeout=15).decode()
        path = self.work / "candidate.zip"
        with ZipFile(path, "w") as archive:
            archive.writestr("HIGHHXAPP.app/Contents/Info.plist", "fixture metadata")
        self.run_release("--artifact", f"macos-{platform.machine().lower()}={path}", "--signing-key", str(key))
        envelope = json.loads((self.work / "latest.json").read_text())
        release = SignedRelease("https://updates.example/latest.json", public)
        with patch.object(release, "open", return_value=BytesIO(json.dumps(envelope).encode())):
            target = release.fetch()["target"]
        self.assertEqual(target["url"], "https://updates.example/candidate.zip")
        exchanged = self.work / "downloaded.zip"
        with patch.object(release, "open", return_value=BytesIO(path.read_bytes())):
            release.download(target, exchanged)
        extracted = extract_bundle(exchanged, self.work / "extracted")
        self.assertEqual((extracted / "Contents/Info.plist").read_text(), "fixture metadata")

        envelope["artifact"] = envelope["artifact"].replace("HIGHHXAPP", "OTHERAPP")
        with patch.object(release, "open", return_value=BytesIO(json.dumps(envelope).encode())):
            with self.assertRaisesRegex(ValueError, "signature"):
                release.fetch()
        with self.assertRaisesRegex(ValueError, "HTTPS origin"):
            release.address("https://unrelated.example/candidate.zip")
        with patch.object(release, "open", return_value=BytesIO(b"A" * target["bytes"])):
            with self.assertRaisesRegex(ValueError, "checksum"):
                release.download(target, self.work / "invalid-checksum.zip")
        self.assertFalse((self.work / "invalid-checksum.zip").exists())


    @unittest.skipUnless(shutil.which("bash"), "Bash is unavailable")
    def test_update_swap_then_rollback_preserves_both_generations(self):
        app = self.work / "HIGHHXAPP.app"
        stage = self.work / "stage" / app.name
        previous = self.work / "previous.app"
        replaced = self.work / "replaced.app"
        for target, label in ((app, "original"), (stage, "new")):
            target.mkdir(parents=True)
            (target / "version").write_text(label)
        script = self.work / "swap.sh"
        script.write_text(SWAP)
        def swap(replacement, backup, mode):
            subprocess.run(["bash", str(script), "2147483647", str(app), str(replacement), str(backup), mode],
                           check=True, capture_output=True, env={**os.environ, "JOT_NO_RELAUNCH": "1"}, timeout=10)
        swap(stage, previous, "update")
        self.assertEqual((app / "version").read_text(), "new")
        self.assertEqual((previous / "version").read_text(), "original")
        swap(previous, replaced, "rollback")
        self.assertEqual((app / "version").read_text(), "original")
        self.assertEqual((replaced / "version").read_text(), "new")
