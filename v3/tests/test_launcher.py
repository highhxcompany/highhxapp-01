import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from highhxapp.launcher import Launcher
from test_workspace import request


class LauncherIntegration(unittest.TestCase):
    def test_stale_result_and_owner_guard(self):
        self.assertIn(request("POST", "/api/launcher", {}, cookie=False)[0], (401,403))
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory).resolve() / "report.txt"
            path.write_text("original")
            launcher = Launcher()
            with patch("highhxapp.launcher.spotlight", return_value=(x for x in [path])):
                result = launcher.search("report","file")[0]
            path.rename(path.with_suffix(".bak"))
            path.write_text("replacement")
            with patch("highhxapp.launcher.sys.platform", "darwin"), patch("highhxapp.launcher.DESKTOP.open") as opening:
                with self.assertRaises(ValueError):
                    launcher.action({"action":"open","key":result["key"],"confirm":True})
                opening.assert_not_called()

    @unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium")
    def test_palette_actions(self):
        from urllib.parse import urlsplit
        from playwright.sync_api import sync_playwright

        def dispatch(route):
            incoming = route.request
            url = urlsplit(incoming.url)
            target = url.path + ("?" + url.query if url.query else "")
            status, headers, body = request(incoming.method, target, incoming.post_data_buffer, **incoming.headers)
            route.fulfill(status=status, headers=headers, body=body)

        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(args=["--single-process", "--in-process-gpu", "--disable-gpu"])
            page = browser.new_page()
            page.set_default_timeout(8000)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.route("http://127.0.0.1:8765/**", dispatch)
            page.goto("http://127.0.0.1:8765/")
            page.locator(".hh-home-hero").wait_for()
            page.evaluate("workspaceShell.openPalette()")
            page.get_by_text("Commands & bookmarks", exact=True).click()
            page.get_by_label("Command name").fill("Search example")
            page.get_by_label("Command keyword").fill("exx")
            page.get_by_label("Action value").fill("https://example.com/search?q={query}")
            page.get_by_text("Save command", exact=True).click()
            page.locator("#launcher-settings [data-close]").click()
            field = page.locator("#hh-palette input")
            field.fill("exx example")
            page.locator(".hh-result").first.click()
            page.locator("#md [data-a='0']").click()
            page.evaluate("store.set('clipboard-shelf',[{text:'shelf example',category:'demo',time:Date.now()}])")
            field.fill("clip demo")
            self.assertIn("shelf example",page.locator(".hh-launch-preview").inner_text())
            self.assertFalse(errors)
            browser.close()

    @unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium")
    def test_command_center_and_gesture_profiles(self):
        from urllib.parse import urlsplit
        from playwright.sync_api import sync_playwright

        def dispatch(route):
            incoming = route.request
            url = urlsplit(incoming.url)
            target = url.path + ("?" + url.query if url.query else "")
            status, headers, body = request(incoming.method, target, incoming.post_data_buffer, **incoming.headers)
            route.fulfill(status=status, headers=headers, body=body)

        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(args=["--single-process", "--in-process-gpu", "--disable-gpu"])
            page = browser.new_page()
            page.set_default_timeout(8000)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.route("http://127.0.0.1:8765/**", dispatch)
            page.goto("http://127.0.0.1:8765/")
            page.locator(".hh-home-hero").wait_for()
            page.evaluate("workspaceShell.openPalette()")
            field = page.locator("#hh-palette input")
            field.fill("Floating quick note")
            page.locator(".hh-launch-preview button").get_by_text("Favorite", exact=True).click()
            field.fill("favorites")
            self.assertIn("Floating quick note",page.locator(".hh-palette-results").inner_text())
            page.locator("#hh-palette [data-close]").click()
            page.evaluate("WorkspaceRoutes.run(FeatureCatalog.get('input-profiles'))")
            page.get_by_text("Add event", exact=True).click()
            page.get_by_label("Input event", exact=True).last.select_option("mouse-3")
            page.get_by_text("Save binding", exact=True).click()
            self.assertEqual(page.evaluate("store.get('input-profiles-v1').profiles[0].rules[0].sequence"),["mouse-2","mouse-3"])
            self.assertFalse(page.evaluate("store.get('input-profiles-v1').enabled"))
            self.assertFalse(errors)
            browser.close()

    @unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium")
    def test_macro_execution(self):
        from urllib.parse import urlsplit
        from playwright.sync_api import sync_playwright

        def dispatch(route):
            incoming = route.request
            url = urlsplit(incoming.url)
            target = url.path + ("?" + url.query if url.query else "")
            status, headers, body = request(incoming.method, target, incoming.post_data_buffer, **incoming.headers)
            route.fulfill(status=status, headers=headers, body=body)

        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(args=["--single-process", "--in-process-gpu", "--disable-gpu"])
            page = browser.new_page()
            page.set_default_timeout(8000)
            errors = []
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.route("http://127.0.0.1:8765/**", dispatch)
            page.goto("http://127.0.0.1:8765/")
            page.locator(".hh-home-hero").wait_for()
            page.evaluate("WorkspaceRoutes.run(FeatureCatalog.get('macros'))")
            page.get_by_label("Command name").fill("Review")
            page.get_by_label("Command keyword").fill("review123")
            page.get_by_label("Action type", exact=True).select_option("set")
            page.get_by_label("Action value").fill("ready=yes")
            page.get_by_text("Add step",exact=True).click()
            page.get_by_label("Action type",exact=True).last.select_option("python")
            page.get_by_label("Action value").last.fill("print(6*7)")
            page.get_by_label("Run if",exact=True).last.fill("ready=yes")
            page.get_by_text("Save command", exact=True).click()
            page.get_by_text("Play saved macro",exact=True).click()
            page.locator("#md [data-a='1']").click()
            page.locator("#launcher-output").wait_for()
            self.assertIn("42",page.locator("#launcher-output").inner_text())
            self.assertFalse(errors)
            browser.close()
