import os
import unittest

from test_workspace import request


class CommercialBrowser(unittest.TestCase):
    @unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium")
    def test_commercial_views(self):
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
            page.evaluate("""async()=>{
              InputProfiles.layouts();
              Expansion.open();
              openTransfers();
              openNetworkActivity();
              await openImageStudio();
            }""")
            page.locator('#image-studio').get_by_role('button',name='Add',exact=True).click()
            page.locator('#image-studio').get_by_role('button',name='Undo',exact=True).click()
            self.assertFalse(errors)
