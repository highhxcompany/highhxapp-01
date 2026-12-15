"""Build the offline calculator from the same expression engine as desktop."""
from pathlib import Path
import os
from urllib.parse import urlsplit

root=Path(__file__).resolve().parents[1]
src=root/'highhxapp/frontend'
out=root/'android/app/src/main/assets'
out.mkdir(exist_ok=True)
code=(src/'calculation_parser.js').read_text()+'\n'+(src/'calculation_workspace.js').read_text().split('function openCalculationWorkspace')[0]
page="""<!doctype html><meta name=viewport content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'">
<style>body{font:16px system-ui;background:#faf9f6}textarea{width:98%;font-size:17px}pre{white-space:pre-wrap}</style>
<textarea rows=9 aria-label="Calculations" maxlength=20000 placeholder="2 km to mi"></textarea><pre aria-live=polite></pre><script>
"""+code+"""
const input=document.querySelector('textarea');
input.oninput=()=>{
 const vars=new Map();
 document.querySelector('pre').textContent=input.value.split('\\n').map(s=>{
   try{return s.trim()?evaluateCalculationLine(s.trim(),vars,'deg'):'';}catch(e){return e.message;}
 }).join('\\n');
};
</script>"""
(out/'calculator.html').write_text(page)
feed=os.getenv('HIGHHX_APK_FEED','')
u=urlsplit(feed)
if feed and (u.scheme!='https' or not u.hostname or u.username or u.query or u.fragment):
    raise ValueError('Use a public HTTPS Android feed URL')
(out/'updates.txt').write_text(feed)
