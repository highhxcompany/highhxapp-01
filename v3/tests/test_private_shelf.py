import os
from pathlib import Path
import tempfile
import unittest

from test_workspace import request


class CommercialBrowser(unittest.TestCase):
    @unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium")
    def test_private_shelf(self):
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
            from test_workspace import runtime
            self.assertIn(request("POST","/api/clipboard_sync",{},cookie=False)[0],(401,403))
            with tempfile.TemporaryDirectory(dir=runtime.ROOT) as folder:
                value=page.evaluate("""async folder=>{
                  openClipboardShelf();
                  const merge=(key,items)=>mergeShelf(folder,key,items,/secret/,7);
                  const key='sample-shelf-key';
                  await merge(key,[{text:'fixture',category:'demo',time:Date.now()}]);
                  try{await merge('another-passphrase',[]);return false;}catch{}
                  return (await merge(key,[]))[0].text;
                }""",str(Path(folder).resolve()))
                self.assertEqual(value,'fixture')
                self.assertNotIn('fixture',(Path(folder)/'highhx-clipboard.enc').read_text())
            self.assertFalse(errors)
