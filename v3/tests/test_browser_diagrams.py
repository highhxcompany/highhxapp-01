"""Chromium verification for local diagram editing and exports."""

import os
import unittest
from urllib.parse import urlsplit

from test_workspace import request


CASES = {
    "DIAGRAM-003": ("flowchart LR\nA[Draft] --> B[Publish]", "Publish"),
    "DIAGRAM-004": ("sequenceDiagram\nparticipant A as Client\nA->>B: Request", "Request"),
    "DIAGRAM-005": ("classDiagram\nclass Account\nAccount : +deposit()\nAccount --> Entry", "+deposit()"),
    "DIAGRAM-006": ("stateDiagram-v2\n[*] --> Draft\nDraft --> Published", "Published"),
    "DIAGRAM-007": ('erDiagram\nACCOUNT ||--o{ ENTRY : "contains"', "contains"),
    "DIAGRAM-008": ("architecture-beta\nservice vault(disk)[Vault]\nservice ui(server)[UI]\nvault:R <-- L:ui", "Vault"),
    "DIAGRAM-009": ("gantt\ntitle Plan\nBuild : task, 2026-05-01, 2d\nRelease : after task, 1d", "Release"),
    "DIAGRAM-010": ("mindmap\n  Roadmap\n    Near-term\n    Later", "Near-term"),
}


@unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium tests")
class DiagramBrowserTests(unittest.TestCase):
    def test_diagram_families_validation_export_and_math(self):
        from playwright.sync_api import expect, sync_playwright

        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(args=["--single-process", "--in-process-gpu", "--disable-gpu"])
            page = browser.new_page(accept_downloads=True)
            page.set_default_timeout(5000)

            def dispatch(route):
                incoming = route.request
                url = urlsplit(incoming.url)
                target = url.path + ("?" + url.query if url.query else "")
                status, headers, body = request(incoming.method, target, incoming.post_data_buffer, **incoming.headers)
                route.fulfill(status=status, headers=headers, body=body)

            page.route("http://127.0.0.1:8765/**", dispatch)
            page.goto("http://127.0.0.1:8765/")
            page.locator("#activity-rail").get_by_role("button", name="Creative", exact=True).click()
            page.locator("#shell-context").get_by_role("button", name="Diagrams and equations", exact=True).click()
            window = page.get_by_role("dialog", name="Diagrams and equations")
            source = window.get_by_role("textbox", name="Source")
            rendered = window.locator("[data-output] svg")
            for requirement, (syntax, text) in CASES.items():
                with self.subTest(requirement=requirement):
                    source.fill(syntax)
                    expect(rendered).to_contain_text(text)
            arrows = page.evaluate(r"""() => {
              const input = 'architecture-beta\nservice a(disk)[Alpha]\nservice b(server)[Beta]\n';
              const path = branch => renderLocalDiagram(input + branch).querySelector('path[marker-end]').getAttribute('d');
              return [path('a:R --> L:b'), path('a:R <-- L:b')];
            }""")
            self.assertNotEqual(arrows[0], arrows[1])
            for extension, signature in (("SVG", b"<svg"), ("PNG", b"\x89PNG\r\n\x1a\n")):
                with page.expect_download() as downloading:
                    window.get_by_role("button", name=f"Export {extension}").click()
                download = downloading.value
                self.assertEqual(download.suggested_filename, f"diagram.{extension.lower()}")
                self.assertTrue(download.path().read_bytes().startswith(signature))
            source.fill("sequenceDiagram\nunsupported")
            expect(window.locator("[data-status]")).to_contain_text("Line 2")
            expect(window.get_by_role("button", name="Export SVG")).to_be_disabled()
            window.get_by_label("Source type").select_option("math")
            source.fill(r"\frac{a_1}{2}")
            expect(window.locator("mfrac")).to_be_visible()
            browser.close()
