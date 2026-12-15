"""Round-trip tests for portable document formats."""

from base64 import b64decode, b64encode
from io import BytesIO
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from xml.etree import ElementTree
from zipfile import ZipFile

from highhxapp.book_docx import WordBook
from highhxapp.book_publish import BookPublisher, validate_epub
from highhxapp.book_store import BookStore
from highhxapp.workbook_store import WorkbookStore, empty_sheet
from highhxapp.workbook_xlsx import export_csv, export_xlsx


class WorkspaceFormats(unittest.TestCase):
    def setUp(self):
        temporary = TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.root = Path(temporary.name)

    def test_xlsx_worksheets_formulas_styles_merges_and_freeze_round_trip(self):
        primary, secondary = empty_sheet("Sales"), empty_sheet("Rates")
        primary["cells"] = {
            "A1": {"input": "12", "format": "currency", "bold": True, "background": "#ffeecc"},
            "A2": {"input": "=A1*Rates!$A$1"},
        }
        primary["freeze"] = [2, 1]
        primary["merges"] = ["C1:D1"]
        secondary["cells"] = {"A1": {"input": "2.5"}}
        source = {"sheets": [primary, secondary]}
        store = WorkbookStore(self.root)
        payload = export_xlsx(source)
        with ZipFile(BytesIO(payload)) as archive:
            self.assertIsNone(archive.testzip())
            for name in archive.namelist():
                ElementTree.fromstring(archive.read(name))
        imported = store.action({"action": "import_xlsx", "name": "Imported", "data": b64encode(payload).decode()})
        sheet = imported["document"]["sheets"][0]
        self.assertEqual(sheet["freeze"], [2, 1])
        self.assertEqual(sheet["merges"], ["C1:D1"])
        self.assertEqual(sheet["cells"]["A1"]["background"].lower(), "#ffeecc")
        self.assertTrue(sheet["cells"]["A1"]["bold"])
        self.assertEqual(sheet["cells"]["A2"]["input"], "=A1*Rates!$A$1")
        self.assertEqual(imported["values"]["A2"]["value"], "30")
        reopened = store.action({"action": "load", "id": imported["id"], "sheet": imported["document"]["sheets"][1]["id"]})
        self.assertEqual(reopened["values"]["A1"]["value"], "2.5")

    def test_csv_import_export_keeps_literal_cells_and_quoted_values(self):
        store = WorkbookStore(self.root)
        result = store.action({"action": "import_csv", "name": "CSV", "text": 'Name,Note\nFirst,"Hello, world"\nSecond,=2+2\n'})
        self.assertEqual(result["values"]["B3"]["value"], "=2+2")
        exported = export_csv(result["document"]["sheets"][0], result["values"]).decode("utf-8-sig")
        self.assertEqual(exported.splitlines(), ["Name,Note", 'First,"Hello, world"', "Second,'=2+2"])

    def book_fixture(self):
        notes, assets = self.root / "Chapters", self.root / "_assets"
        notes.mkdir()
        assets.mkdir()
        image = b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jMWQAAAAASUVORK5CYII=")
        (assets / "cover.png").write_bytes(image)
        (notes / "a.md").write_text("# Opening\n\n[Next](b.md#details) [^one] [@source]\n\n"
                                     "![Pixel](../_assets/cover.png)\n\n[^one]: A footnote.\n", encoding="utf-8")
        (notes / "b.md").write_text("# Second\n\n## Details\n\nThe second chapter.", encoding="utf-8")
        store = BookStore(self.root)
        book = store.action({"action": "save", "title": "Verification Book", "author": "Research Author",
                             "language": "en-GB", "description": "A local fixture", "cover": "cover.png",
                             "style": "modern", "bibliography": "source | The cited source",
                             "chapters": [{"source": "Chapters/a.md", "title": "Opening"},
                                          {"source": "Chapters/b.md", "title": "Second"}]})
        return store, store.load(book["id"]), image

    def test_epub_chapters_navigation_anchors_cover_and_bibliography(self):
        store, book, image = self.book_fixture()
        exported, checks = BookPublisher(store, book, "epub").epub()
        self.assertEqual(checks, validate_epub(exported))
        with ZipFile(BytesIO(exported)) as archive:
            self.assertEqual(archive.namelist()[0], "mimetype")
            xhtml = b"\n".join(archive.read(name) for name in archive.namelist() if name.endswith(".xhtml"))
            opf = archive.read("EPUB/package.opf")
            for phrase in (b"Research Author", b"en-GB", b"cover-image", b"Verification Book"):
                self.assertIn(phrase, opf)
            for phrase in (b"Opening", b"Second", b"A footnote.", b"The cited source", b"chapter-2.xhtml#h-details"):
                self.assertIn(phrase, xhtml)
            self.assertLess(xhtml.index(b"Opening"), xhtml.index(b"Second"))
            self.assertTrue(any(archive.read(name) == image for name in archive.namelist() if name.endswith(".png")))

    def test_html_markdown_and_word_exports_use_real_source(self):
        store, book, _ = self.book_fixture()
        html = BookPublisher(store, book, "html").html()
        self.assertIn(b'data:image/png;base64,', html)
        self.assertIn(b'system-ui', html)
        self.assertIn(b'The second chapter.', html)
        slides = BookPublisher(store, book, "html").html(slides=True)
        self.assertIn(b'scroll-snap-align:start', slides)
        markdown = BookPublisher(store, book, "markdown").markdown()
        self.assertIn(b'## Opening', markdown)
        self.assertIn(b'[Next](b.md#details)', markdown)
        docx = WordBook(BookPublisher(store, book, "docx")).package()
        with ZipFile(BytesIO(docx)) as archive:
            root = ElementTree.fromstring(archive.read("word/document.xml"))
            content = " ".join(root.itertext())
            self.assertIn("The second chapter.", content)
            self.assertIn("Research Author", content)
            self.assertTrue(any(name.startswith("word/media/") for name in archive.namelist()))
