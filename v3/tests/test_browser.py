"""Run Chromium against the actual handler through Playwright request routing."""

import os
import unittest
from urllib.parse import urlsplit

from test_workspace import request, runtime


@unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium tests")
class BrowserWorkflow(unittest.TestCase):
    def test_search_then_open_linked_note(self):
        from playwright.sync_api import expect, sync_playwright

        first = runtime.ROOT / "Inbox" / "Browser Graph Source.md"
        second = runtime.ROOT / "Inbox" / "Browser Graph Target.md"
        first.write_text("Browser Graph Source\n\n[[Browser Graph Target]]\nUnique browser zircon #zkgraph")
        second.write_text('Browser Graph Target\n\nLinked result.\n\n<!--jot {"stage":"review"}-->')
        self.addCleanup(first.unlink, missing_ok=True)
        self.addCleanup(second.unlink, missing_ok=True)
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                args=["--single-process", "--in-process-gpu", "--disable-gpu"]
            )
            try:
                page = browser.new_page()
                page.set_default_timeout(5000)
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))

                def dispatch(route):
                    incoming = route.request
                    url = urlsplit(incoming.url)
                    target = url.path + ("?" + url.query if url.query else "")
                    status, headers, body = request(
                        incoming.method, target, incoming.post_data_buffer, **incoming.headers
                    )
                    route.fulfill(status=status, headers=headers, body=body)

                page.route("http://127.0.0.1:8765/**", dispatch)
                page.goto("http://127.0.0.1:8765/")
                expect(page.locator(".hh-home-hero")).to_be_visible()
                page.keyboard.press("Control+p")
                page.get_by_role("textbox", name="Find notes").fill("zircon")
                page.locator("#swl .swr").get_by_text("Browser Graph Source").click()
                expect(page.locator("#title")).to_have_value(first.stem)
                page.locator("#shell-context").get_by_role("button", name="Knowledge graph", exact=True).click()
                page.get_by_role("dialog", name="Knowledge graph").wait_for()
                page.get_by_role("button", name="Close", exact=True).click()
                page.get_by_title("Show links around this note").click()
                page.get_by_role("dialog", name="Knowledge graph").wait_for()
                self.assertIn("1 links", page.locator(".knowledge-status").inner_text())
                page.get_by_role("button", name="Show all notes").click()
                page.get_by_label("Folder", exact=True).select_option("Inbox")
                page.get_by_label("Tag", exact=True).fill("zkgraph")
                expect(page.locator(".knowledge-list button")).to_have_count(1)
                page.get_by_label("Tag", exact=True).clear()
                page.get_by_label("Property", exact=True).fill("stage=review")
                expect(page.locator(".knowledge-list button")).to_have_count(1)
                page.get_by_label("Property", exact=True).clear()
                page.locator(".knowledge-list").get_by_role("button", name=second.stem).click()
                expect(page.locator("#title")).to_have_value(second.stem)
                page.get_by_title("Open Markdown source").click()
                editor = page.get_by_role("dialog", name="Markdown source")
                editor.get_by_role("textbox", name="Source").fill(
                    second.stem + "\n\n## Raw heading\n\nA raw Markdown edit."
                )
                expect(editor.get_by_role("heading", name="Raw heading")).to_be_visible()
                editor.get_by_role("button", name="Save Markdown").click()
                expect(editor).to_have_count(0)
                self.assertEqual(second.read_text(),
                                 second.stem + '\n\n## Raw heading\n\nA raw Markdown edit.\n\n<!--jot {"stage": "review"}-->')
                page.locator("#shell-header").get_by_role("button", name="All tools").click()
                tool_search = page.get_by_role("searchbox", name="Filter tools")
                tool_search.fill("search index")
                page.get_by_role("button", name="Open Search index maintenance", exact=True).click()
                index = page.get_by_role("dialog", name="Search index maintenance")
                index.get_by_role("button", name="Check index").click()
                expect(index.get_by_role("status")).to_contain_text("indexed documents checked")
                index.get_by_role("button", name="Close", exact=True).click()
                page.keyboard.press("Control+Alt+KeyK")
                palette = page.get_by_role("searchbox", name="Search tools or notes")
                palette.fill("diagnostics")
                page.get_by_role("button", name="Application diagnostics Settings").click()
                diagnostics = page.get_by_role("dialog", name="Application diagnostics")
                expect(diagnostics.get_by_role("button", name="Download diagnostics")).to_be_visible()
                diagnostics.get_by_role("button", name="Close", exact=True).click()
                page.keyboard.press("Control+,")
                settings = page.get_by_role("dialog", name="Settings✕")
                settings.get_by_role("searchbox", name="Search settings").fill("Appearance")
                expect(settings.get_by_role("heading", name="Calendar & email")).to_be_hidden()
                settings.get_by_role("button", name="Royal Premium").click()
                expect(page.locator("html")).to_have_attribute("data-highh", "royal")
                settings.locator("#stx").click()
                page.locator("#shell-header").get_by_role("button", name="All tools").click()
                page.get_by_role("searchbox", name="Filter tools").fill("Note collections")
                page.get_by_role("button", name="Open Note collections", exact=True).click()
                collections = page.get_by_role("dialog", name="Note collections", exact=True)
                collections.get_by_role("button", name="New collection").click()
                form = page.get_by_role("dialog", name="New collection")
                form.get_by_label("Collection name").fill("Graph links")
                form.get_by_label("Note search query").fill("zircon")
                form.get_by_role("button", name="Save", exact=True).click()
                expect(collections.get_by_role("button", name="Browser Graph Source Inbox")).to_be_visible()
                page.reload()
                page.locator("#shell-header").get_by_role("button", name="All tools").click()
                page.get_by_role("searchbox", name="Filter tools").fill("Note collections")
                page.get_by_role("button", name="Open Note collections", exact=True).click()
                expect(collections.get_by_role("button", name="Browser Graph Source Inbox")).to_be_visible()
                self.assertEqual(errors, [])
            finally:
                browser.close()
