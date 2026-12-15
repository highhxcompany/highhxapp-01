"""Chromium verification for notebook documents without requiring a kernel."""

import json
import os
import unittest
from urllib.parse import urlsplit

from test_workspace import request, runtime


@unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium tests")
class NotebookBrowserTests(unittest.TestCase):
    def test_portable_file_autosave_checkpoint_restore_export_and_rich_output(self):
        from playwright.sync_api import expect, sync_playwright

        relative = "Inbox/Notebook verification.ipynb"
        path = runtime.ROOT / relative
        self.addCleanup(path.unlink, missing_ok=True)
        payload = {"metadata": {}, "nbformat": 4, "nbformat_minor": 5, "cells": [
            {"id": "markdown-example", "cell_type": "markdown", "source": ["## Notebook heading"], "metadata": {}},
            {"id": "code-example", "cell_type": "code", "source": ["print('preserved')"], "metadata": {},
             "execution_count": 7, "outputs": [
                 {"name": "stdout", "output_type": "stream", "text": "saved stdout"},
                 {"name": "stderr", "output_type": "stream", "text": "saved stderr"},
                 {"output_type": "display_data", "metadata": {},
                  "data": {"text/html": "<table><tr><th>Quantity</th><td>42</td></tr></table>"}},
                 {"output_type": "display_data", "metadata": {}, "data": {
                     "image/png": "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jMWQAAAAASUVORK5CYII="}},
                 {"output_type": "display_data", "metadata": {}, "data": {
                     "application/vnd.plotly.v1+json": {"data": [{"type": "bar", "x": ["Apples"], "y": [5]}],
                                                       "layout": {"title": {"text": "Notebook chart"}}}}},
             ]},
        ]}
        status, _, body = request("POST", "/api/notebooks", {"action": "import", "path": relative, "notebook": payload})
        self.assertEqual(status, 200, body)

        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(args=["--single-process", "--in-process-gpu", "--disable-gpu"])
            page = browser.new_page(accept_downloads=True)
            page.set_default_timeout(5000)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))

            def dispatch(route):
                incoming = route.request
                url = urlsplit(incoming.url)
                target = url.path + ("?" + url.query if url.query else "")
                status, headers, body = request(incoming.method, target, incoming.post_data_buffer, **incoming.headers)
                route.fulfill(status=status, headers=headers, body=body)

            page.route("http://127.0.0.1:8765/**", dispatch)
            page.goto("http://127.0.0.1:8765/")
            page.locator("#activity-rail").get_by_role("button", name="Knowledge", exact=True).click()
            page.locator("#shell-context").get_by_role("button", name="Notebooks", exact=True).click()
            workspace = page.get_by_role("dialog", name="Notebooks")
            workspace.locator("[data-files]").select_option(relative)
            expect(workspace.get_by_role("heading", name="Notebook heading")).to_be_visible()
            expect(workspace.get_by_label("Standard output")).to_have_text("saved stdout")
            expect(workspace.get_by_label("Standard error")).to_have_text("saved stderr")
            expect(workspace.get_by_role("cell", name="42")).to_be_visible()
            expect(workspace.get_by_role("img", name="Notebook image")).to_be_visible()
            expect(workspace.get_by_role("img", name="Notebook chart")).to_be_visible()

            workspace.get_by_role("button", name="Create checkpoint").click()
            expect(workspace.locator("[data-status]")).to_have_text("Checkpoint saved.")
            editable = workspace.get_by_role("textbox", name="Cell 1 source")
            editable.fill("## Earlier edit")
            editable.fill("## Saved edit")
            expect(workspace.locator("[data-status]")).to_have_text("Notebook saved.")
            self.assertEqual(json.loads(path.read_text())["cells"][0]["source"], "## Saved edit")

            page.once("dialog", lambda dialog: dialog.accept())
            workspace.get_by_role("button", name="Restore checkpoint").click()
            expect(editable).to_have_value("## Notebook heading")
            with page.expect_download() as download:
                workspace.get_by_role("button", name="Export IPYNB").click()
            exported = json.loads(download.value.path().read_text())
            self.assertEqual(exported, payload)
            self.assertEqual(errors, [])
            browser.close()
