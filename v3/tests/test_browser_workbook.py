"""End-to-end workbook authoring, validation, and charts."""

import json
import os
import unittest
from urllib.parse import urlsplit
from uuid import uuid4

from test_workspace import request, runtime


@unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium tests")
class WorkbookBrowserTests(unittest.TestCase):
    def test_pivot_chart_types_selection_and_note_embed(self):
        from playwright.sync_api import expect, sync_playwright

        name = "Chart verification " + uuid4().hex[:6]
        _, _, payload = request("POST", "/api/workbooks", {
            "action": "import_csv", "name": name, "text": "Group,Series,Amount\n1,10,34\n2,10,12\n3,20,48\n",
        })
        persisted = json.loads(payload)
        workbook_id = persisted["id"]
        self.addCleanup(request, "POST", "/api/workbooks", {"action": "delete", "id": workbook_id})

        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(args=["--single-process", "--in-process-gpu", "--disable-gpu"])
            page = browser.new_page()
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
            page.locator("#activity-rail").get_by_role("button", name="Creative", exact=True).click()
            page.locator("#shell-context").get_by_role("button", name="Spreadsheets and charts", exact=True).click()
            workspace = page.get_by_role("dialog", name="Spreadsheets")
            workspace.get_by_role("combobox", name="Workbook", exact=True).select_option(label=name)

            for chart_type in ("bar", "line", "pie", "scatter", "area"):
                with self.subTest(chart=chart_type):
                    workspace.get_by_role("button", name="New chart").click()
                    form = page.get_by_role("dialog", name="New chart")
                    form.get_by_label("Title").fill(chart_type)
                    form.get_by_label("Range").fill("A1:C4")
                    form.get_by_label("Chart type").select_option(chart_type)
                    form.get_by_role("button", name="Create chart").click()
                    charts = page.locator("#sheet-charts")
                    canvas = charts.locator(f'canvas[aria-label="{chart_type}"]')
                    expect(canvas).to_be_visible()
                    canvas.press("ArrowRight")
                    expect(canvas.locator("xpath=following-sibling::p[1]")).to_contain_text("34")
                    color_count = canvas.evaluate("""cv => {
                      const data = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data;
                      let colored = 0;
                      for (let i = 0; i < data.length; i += 4) {
                        if (data[i] === 217 && data[i+1] === 140 && data[i+2] === 50) colored++;
                      }
                      return colored;
                    }""")
                    self.assertGreater(color_count, 3)
                    charts.get_by_role("button", name="Close").click()

            workspace.get_by_role("button", name="Pivot", exact=True).click()
            form = page.get_by_role("dialog", name="Create pivot table")
            form.get_by_label("Source range with headers").fill("A1:C4")
            form.get_by_label("Row group column").fill("B")
            form.get_by_label("Column group").fill("A")
            form.get_by_label("Value column").fill("C")
            form.get_by_role("button", name="Insert new worksheet").click()
            expect(workspace.get_by_role("button", name="Pivot", exact=True).last).to_have_attribute("aria-pressed", "true")
            expect(workspace.get_by_role("gridcell", name="E4 94")).to_be_visible()
            workspace.get_by_role("button", name="Close").click()
            expect(workspace).to_have_count(0)

            _, _, payload = request("POST", "/api/workbooks", {"action": "load", "id": workbook_id})
            summary = json.loads(payload)
            self.assertEqual(len(summary["document"]["sheets"]), 2)
            sheet = summary["document"]["sheets"][0]
            chart = next(item for item in sheet["charts"] if item["type"] == "bar")
            note = runtime.ROOT / "Inbox" / (name + " note.md")
            note.write_text(f"{name} note\n\n![[workbook:{workbook_id}#{sheet['id']}#{chart['id']}]]", encoding="utf-8")
            self.addCleanup(note.unlink, missing_ok=True)
            page.reload()
            page.keyboard.press("Control+p")
            page.get_by_role("textbox", name="Find notes").fill("Chart verification")
            page.locator("#swl .swr").get_by_text(name + " note").click()
            expect(page.locator(".note-embed canvas")).to_be_visible()
            self.assertEqual(errors, [])
            browser.close()
