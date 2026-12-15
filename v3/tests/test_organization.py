import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest

from highhxapp.organizer import Organizer


@unittest.skipUnless(sys.platform=="darwin","Uses exclusive macOS rename")
class OrganizerChecks(unittest.TestCase):
    def setUp(self):
        temp=TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        root=Path(temp.name).resolve()
        self.folder=root/"Downloads"
        self.folder.mkdir()
        self.service=Organizer(root/"private",lambda path:path.resolve())
        self.file=self.folder/"one.txt"
        self.file.write_text("example")
        self.config={"action":"preview","root":str(self.folder),"rules":[
            {"pattern":"*.txt","kind":"rename","target":"old-{stem}{ext}","chain":True},
            {"kind":"move","content":"example","target":"{type}"}]}

    def test_preview_apply_and_undo(self):
        token=self.service.action(self.config)["id"]
        self.assertTrue(self.file.exists())
        result=self.service.action({"action":"apply","id":token,"confirm":True})
        self.assertEqual(result["applied"],2,result)
        self.assertEqual((self.folder/"text/old-one.txt").read_text(),"example")
        for row in self.service.action({"action":"history"}):
            self.service.action({"action":"undo","id":row["id"],"confirm":True})
        self.assertEqual(self.file.read_text(),"example")

    def test_collision_and_stale_input(self):
        token=self.service.action(self.config)["id"]
        destination=self.folder/"old-one.txt"
        destination.write_text("preserve")
        result=self.service.action({"action":"apply","id":token,"confirm":True})
        self.assertEqual(result["applied"],0)
        self.assertEqual(destination.read_text(),"preserve")
        destination.rename(self.folder/"different.bin")
        token=self.service.action(self.config)["id"]
        self.file.write_text("new")
        result=self.service.action({"action":"apply","id":token,"confirm":True})
        self.assertEqual(result["applied"],0)
