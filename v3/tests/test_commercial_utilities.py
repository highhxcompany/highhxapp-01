"""Exercise real scan reports without touching the user's Trash or opening apps."""
import os
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

from highhxapp.desktop_platform import DesktopPlatform
from highhxapp.disk_inventory import review_item, scan_disk, trash_scanned
from test_workspace import request, runtime


class UtilitySafety(unittest.TestCase):
    def test_owner_routes(self):
        for path in ("desktop_apps", "disk_locations", "disk_trash", "cleaner"):
            self.assertIn(request("POST", "/api/" + path, {}, cookie=False)[0], (401, 403))
        for path in ("desktop_apps", "disk_locations", "system_monitor"):
            self.assertEqual(request("POST", "/api/" + path, {})[0], 200)

    def test_launch_requires_confirmation_and_installed_bundle(self):
        runner = Mock()
        desktop = DesktopPlatform("darwin", runner)
        for payload in ({"launch": "/Applications/Safari.app"},
                        {"launch": "/tmp/other.app", "confirmed": True}):
            with self.assertRaises(ValueError):
                desktop.applications(payload)
        runner.run.assert_not_called()

    def test_review_rejects_changed_linked_excluded_and_unauthorized_items(self):
        with TemporaryDirectory() as temp:
            root = Path(temp).resolve()
            file = root / "sample"
            file.write_text("before")
            (root / "excluded").write_text("other")
            report = scan_disk(root, hidden=False, duplicates=True, excludes={"excluded"}, context=Mock())
            with patch("highhxapp.disk_inventory.cleanup_locations", return_value={"Downloads": str(root)}):
                self.assertEqual(review_item(report, "sample"), (file, file.stat().st_ino))
                with self.assertRaises(ValueError):
                    trash_scanned(report, {"path": "sample"})
                for path in ("../sample", str(file), "excluded"):
                    with self.assertRaises(ValueError):
                        review_item(report, path)
                link = root / "linked"
                link.hardlink_to(file)
                with self.assertRaises(ValueError):
                    review_item(report, "sample")
                link.unlink()
                file.write_text("changed")
                with self.assertRaises(ValueError):
                    review_item(report, "sample")
                file.unlink()
                file.symlink_to(root / "excluded")
                with self.assertRaises(ValueError):
                    review_item(report, "sample")


class UtilityBrowser(unittest.TestCase):
    @unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium")
    def test_registry_palette_monitor_and_calculations(self):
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
            page.evaluate("FeatureCatalog.tools()")
            self.assertEqual(page.evaluate("FeatureCatalog.groups().length"), 14)
            self.assertGreaterEqual(page.evaluate("FeatureCatalog.entries().length"), 301)
            self.assertEqual(page.evaluate("new Set(FeatureCatalog.entries().map(entry=>entry.id)).size"), page.evaluate("FeatureCatalog.entries().length"))
            self.assertEqual(page.evaluate("Object.keys(HIGHH_PALETTES).length"), 9)
            page.evaluate("WorkspaceRoutes.run(FeatureCatalog.get('focus-sessions'))")
            page.get_by_label("Session name").fill("Test session")
            page.get_by_text("Start focus", exact=True).click()
            page.locator("#pomo [data-a=pause]").click()
            self.assertIn("Resume", page.locator("#pomo").inner_text())
            page.locator("#pomo [data-a=stop]").click()
            page.evaluate("workspaceShell.configuration(FeatureCatalog.get('disk-inventory'))")
            page.get_by_label("Search alias").fill("storagecheck")
            page.get_by_label("In-app keyboard shortcut").select_option("7")
            page.get_by_text("Save shortcuts", exact=True).click()
            self.assertEqual(page.evaluate("FeatureCatalog.search('storagecheck')[0].id"), "disk-inventory")
            page.locator("#hh-configuration [data-close]").click()
            page.evaluate("workspaceShell.openPalette()")
            page.locator("#hh-palette input").fill("= loan 1200 at 0% for 1 year")
            self.assertIn("100 / month", page.locator(".hh-palette-results").inner_text())
            page.locator("#hh-palette [data-close]").click()
            page.evaluate("openCalculationWorkspace()")
            page.get_by_label("Calculations", exact=True).fill(
                "days from 2028-02-28 to 2028-03-01\n0xff xor 0b1010\n23:45 to 01:00\n"
                "margin on 250 cost 150\n100 plus 18% tax\ninterest 500 at 5% for 2 years")
            page.locator(".hh-calc-results strong").first.wait_for()
            self.assertEqual(page.locator(".hh-calc-results strong").all_text_contents(),
                             ["2 days", "245", "75 min", "40%", "118", "50 simple interest"])
            self.assertEqual(page.evaluate("""() => {
              const vars=new Map();
              evaluateCalculationLine('rate USD INR 83.5 2025-01-01',vars,'deg');
              return evaluateCalculationLine('10 USD to INR',vars,'deg');
            }"""), "835 INR · offline user rate 2025-01-01")
            page.evaluate("openSystemWorkspace()")
            page.locator(".hh-system-metrics strong").first.wait_for()
            page.keyboard.press("Control+Alt+7")
            page.locator(".hh-disk-form").wait_for()
            runtime.BACKGROUND.start()
            self.addCleanup(runtime.BACKGROUND.close)
            with TemporaryDirectory(dir=runtime.ROOT) as sample:
                (Path(sample) / "file.txt").write_text("storage")
                page.get_by_label("Folder path", exact=True).fill(sample)
                page.get_by_text("Scan folder", exact=True).click()
                page.get_by_text("Sunburst", exact=True).click()
                page.locator(".hh-sunburst path").first.wait_for()
            page.evaluate("openWorkspace('capture')")
            page.evaluate("""async () => {
              const canvas=document.createElement('canvas');
              canvas.getContext('2d').fillRect(0,0,10,10);
              const blob=await new Promise(resolve=>canvas.toBlob(resolve));
              const files=new DataTransfer();
              files.items.add(new File([blob],'test.png',{type:'image/png'}));
              const field=document.querySelector('[data-open-image]');
              field.files=files.files;
              field.dispatchEvent(new Event('change'));
            }""")
            page.locator("[data-history] button").first.wait_for()
            page.locator("[data-ev]").fill("1")
            page.locator("[data-adjust]").click()
            self.assertTrue(page.locator("[data-undo]").is_enabled())
            page.locator("[data-undo]").click()
            self.assertTrue(page.locator("[data-redo]").is_enabled())
            page.locator("[data-pin-image]").click()
            page.locator("#hh-pin canvas").wait_for()
            page.locator("#hh-pin button").click()
            self.assertEqual(page.evaluate("""async () => {
              const sheet=document.createElement('canvas');
              sheet.width=160;sheet.height=190;
              const paint=sheet.getContext('2d');
              for(let i=0;i<190;i++){
                paint.fillStyle='rgb(0,'+(i*73%251)+',0)';
                paint.fillRect(0,i,160,1);
              }
              const frame=document.createElement('canvas');frame.width=160;frame.height=120;
              const ctx=frame.getContext('2d');
              ctx.drawImage(sheet,0,0);
              const studio=Object.create(CaptureStudio.prototype);
              studio.work={editor:{canvas:frame}};
              const bottom=document.createElement('canvas');bottom.width=160;bottom.height=120;
              bottom.getContext('2d').drawImage(sheet,0,-70);
              const image=await studio.append(await new Promise(resolve=>bottom.toBlob(resolve)));
              return (await createImageBitmap(image)).height;
            }"""), 190)
            self.assertFalse(errors)
            browser.close()
