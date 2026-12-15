import os
import unittest

from test_workspace import request


class CommercialIntegration(unittest.TestCase):
    @unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium")
    def test_new_routes(self):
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
            info=page.evaluate("""async()=>{
                await FeatureCatalog.tools();
                return [FeatureCatalog.entries().length,FeatureCatalog.groups().length,Object.keys(HIGHH_PALETTES).length];
            }""")
            print("Registry", info)
            self.assertGreaterEqual(info[0],300)
            self.assertEqual(info[1:],[14,9])
            for path in ('transfers','network_activity','markdown_docx'):
                self.assertIn(request('POST','/api/'+path,{},cookie=False)[0],(401,403))
            page.evaluate("""async()=>{
                await WorkspaceRoutes.run(FeatureCatalog.get('audio-studio'));
                const wav=studioWave(new Float32Array([0,.5,-.5,1]),48000);
                if(wav.size!==52)throw Error('WAV header');
            }""")
            page.locator('#audio-studio').get_by_role('button',name='Save mixer preset').click()
            page.evaluate("document.querySelector('#audio-studio').close()")
            page.evaluate("""async()=>{
                const {id}=await api('/api/projects',{action:'create',name:'Planning'});
                await openProjectWorkspace({project:id,view:'planner'});
            }""")
            page.get_by_placeholder('Capture · e.g. Send proposal tomorrow').fill('Draft tomorrow')
            page.get_by_text('Add to Inbox',exact=True).click()
            page.get_by_text('Draft',exact=True).first.wait_for()
            page.get_by_text('Upcoming',exact=True).first.click()
            page.locator('#project-workspace').get_by_text('Draft',exact=True).first.wait_for()
            page.evaluate("document.querySelector('#project-workspace').close()")
            page.evaluate("WorkspaceRoutes.run(FeatureCatalog.get('focus-sessions'))")
            page.locator('#focus-sessions').get_by_label('Profile name').fill('Work')
            page.locator('#focus-sessions').get_by_text('Save profile',exact=True).click()
            page.locator('#focus-sessions').get_by_text('Profile saved.').wait_for()
            page.evaluate("document.querySelector('#focus-sessions').close()")
            page.evaluate("""async()=>{
                const {path}=await api('/api/new_note',{folder:''});
                await openNote(path);
                await openMarkdownSource();
            }""")
            page.locator('#markdown-source [aria-label="Insert Markdown"]').select_option('Mermaid')
            page.locator('#markdown-source').get_by_text('Insert',exact=True).click()
            page.locator('#markdown-source .source-preview svg').first.wait_for()
            self.assertEqual(errors,[])

    @unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium")
    def test_composition(self):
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
            page.evaluate("WorkspaceRoutes.run(FeatureCatalog.get('image-studio'))")
            page.locator("#image-studio .art-stage canvas").wait_for()
            page.evaluate("""async()=>{
              const node=document.createElement('canvas');
              node.width=64;node.height=48;
              const ctx=node.getContext('2d');ctx.fillStyle='#ee1111';ctx.fillRect(0,0,64,48);
              const blob=await new Promise(r=>node.toBlob(r));
              const dt=new DataTransfer();
              dt.items.add(new File([blob],'fixture.png',{type:'image/png'}));
              const choose=document.querySelector('#image-studio [aria-label="Open as layers"]');
              choose.files=dt.files;
              await choose.onchange();
            }""")
            page.locator('#image-studio').get_by_text('fixture.png',exact=True).first.wait_for()
            page.locator('#image-studio').get_by_text('Mono',exact=True).click()
            with page.expect_download() as saving:
                page.locator('#image-studio').get_by_text('Export',exact=True).click()
            from PIL import Image
            with Image.open(saving.value.path()) as result:
                self.assertEqual(result.size,(64,48))
                r,g,b,a=result.convert('RGBA').getpixel((10,10))
                self.assertEqual((g,b,a),(r,r,255))
                self.assertGreater(r,0)
            self.assertFalse(errors)

    @unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium")
    def test_studio_aac(self):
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
            result=page.evaluate("""async()=>{
              await WorkspaceRoutes.run(FeatureCatalog.get('audio-studio'));
              if(!document.querySelector('#audio-studio option[value="aac"]'))throw Error('AAC menu is missing');
              const samples=Float32Array.from({length:48000},(_,i)=>.5*Math.sin(i*2*Math.PI*440/48000));
              const packet=new Uint8Array(await (await studioAAC(samples,48000)).arrayBuffer());
              let offset=0,count=0;
              while(offset<packet.length){
                const length=((packet[offset+3]&3)<<11)|(packet[offset+4]<<3)|(packet[offset+5]>>5);
                if(packet[offset]!==255||(packet[offset+1]&246)!==240||length<7)throw Error('Invalid ADTS frame');
                offset+=length;count++;
              }
              const offline=new OfflineAudioContext(1,48000,48000);
              const decoded=(await offline.decodeAudioData(packet.buffer.slice(0))).getChannelData(0);
              let peak=0,cycles=0;
              for(let i=1;i<decoded.length;i++){
                peak=Math.max(peak,Math.abs(decoded[i]));
                if(decoded[i-1]<=.02&&decoded[i]>.02)cycles++;
              }
              return [count,offset,packet.length,peak,cycles];
            }""")
            self.assertAlmostEqual(result[3],.5,delta=.025)
            self.assertAlmostEqual(result[4],440,delta=1)
            print("AAC frames and bytes",result)
            self.assertTrue(46<=result[0]<=50)
            self.assertEqual(result[1],result[2])
            self.assertFalse(errors)

    @unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium")
    def test_saved_templates_and_calculation_reports(self):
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
            page.evaluate("WorkspaceRoutes.run(FeatureCatalog.get('text-expansion'))")
            panel=page.locator('#text-expansion')
            for name,tag in [('Email',';mail'),('Code',';fn')]:
                panel.get_by_text(name,exact=True).click()
                self.assertEqual(panel.get_by_label('Abbreviation',exact=True).input_value(),tag)
                self.assertIn('{{cursor}}',panel.get_by_label('Template',exact=True).input_value())
                panel.get_by_text('Save template',exact=True).click()
                panel.get_by_text(tag,exact=True).wait_for()
            panel.get_by_label('Search snippets').fill('Email')
            self.assertEqual(panel.get_by_text(';fn',exact=True).count(),0)
            panel.locator('summary').click()
            with page.expect_download() as export:
                panel.get_by_text('Export JSON').click()
            import json
            entries=json.loads(export.value.path().read_text())
            self.assertEqual([r['group'] for r in entries],['Email','Code'])
            panel.locator('[data-close]').click()
            page.evaluate('workspaceShell.openPalette()')
            page.locator('#hh-palette input').fill('snip function')
            page.locator('.hh-palette-results').get_by_text(';fn',exact=True).wait_for()
            page.locator('#hh-palette [data-close]').click()
            page.evaluate("WorkspaceRoutes.run(FeatureCatalog.get('calculation-documents'))")
            calc=page.locator('#calculation-workspace')
            calc.get_by_label('Document title').fill('Fixture')
            source=calc.get_by_label('Calculations',exact=True)
            source.fill(chr(10).join(['net = 150','ans plus 20','12 percent of net','5 km to m','interest 1200 at 6% for 1 year',
                'loan 1200 at 0% for 1 year','net plus 10% tax','margin on 200 cost 50','sqrt(144)',
                'rate EUR USD 1.25 2026-01-01T02:30Z','50 EUR to USD']))
            source.blur()
            expected=['150','170','18','5000 m','72 simple interest','100 / month','165','75%','12',
                      'Offline user rate · 2026-01-01T02:30Z','62.5 USD · offline user rate 2026-01-01T02:30Z']
            self.assertEqual(calc.locator('.hh-calc-results strong').all_text_contents(),expected)
            calc.get_by_text('Save document',exact=True).click()
            self.assertEqual(page.evaluate("store.get('calculation-documents',[])[0].title"),'Fixture')
            self.assertEqual(page.evaluate("store.get('calc-history',[]).length"),11)
            with page.expect_download() as output:
                calc.get_by_text('Export calculations',exact=True).click()
            report=output.value.path().read_text()
            for value in expected:self.assertIn(' = '+value,report)
            self.assertFalse(errors)

    @unittest.skipUnless(os.environ.get("HIGHHX_BROWSER_TESTS"), "opt-in Chromium")
    def test_rendered_document_export(self):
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
            page.evaluate("""async()=>{
                const {path}=await api('/api/new_note',{folder:''});
                await openNote(path);
                await openMarkdownSource();
            }""")
            dialog=page.locator('#markdown-source')
            dialog.get_by_label('Document theme').select_option('Book')
            dialog.locator('details > summary').first.click()
            dialog.get_by_label('Document CSS').fill('h1 { color: teal; }')
            content=r"""# Fixture

| Name | Result |
| --- | --- |
| Sample | 42 |

```js
const amount = 42
```

$$
\frac{x}{2}
$$

```mermaid
flowchart LR
A[Start] --> B[Finish]
```
"""
            dialog.locator('.source-panes textarea').fill(content)
            dialog.locator('.source-preview math').wait_for()
            self.assertIn('min read',dialog.inner_text())
            with page.expect_download() as saving:
                dialog.get_by_text('HTML',exact=True).click()
            html=saving.value.path().read_text()
            for token in ('<svg','<mfrac','<table','class="tk"','color: teal','Georgia','Finish'):
                self.assertIn(token,html[:100000])
            self.assertNotIn('Export SVG',html)
            self.assertFalse(errors)
