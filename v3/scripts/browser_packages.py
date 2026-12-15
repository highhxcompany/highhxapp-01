from pathlib import Path
import argparse,json,re,shutil,sys

root=Path(__file__).resolve().parents[1]
version=json.loads((root/'highhxapp/resources/release.json').read_text())['version']
parser=argparse.ArgumentParser()
parser.add_argument('--folder',type=Path)
parser.add_argument('--extension-id')
parser.add_argument('--output',type=Path,default=root/'build/extensions')
args=parser.parse_args()
for browser in ('chrome','edge','firefox','safari'):
    folder=args.output/browser
    folder.mkdir(parents=True,exist_ok=True)
    manifest=dict(manifest_version=3,name="HIGHHXAPP Clipper",version=version,action=dict(default_popup="popup.html"),
        permissions=['activeTab','scripting','storage','contextMenus','alarms','declarativeNetRequest'],
        optional_permissions=['nativeMessaging'],background={'service_worker':'background.js'})
    if browser=='firefox':
        manifest['background']={'scripts':['background.js']}
        manifest['browser_specific_settings']={'gecko':{'id':'clipper@highhx.app','strict_min_version':'128.0'}}
    for name in ('popup.html','popup.js','background.js'):shutil.copyfile(root/'extension'/name,folder/name)
    (folder/'manifest.json').write_text(json.dumps(manifest,indent=2))
if args.folder:
    if not args.folder.is_dir() or not re.fullmatch('[a-p]{32}',args.extension_id or ''):parser.error('Choose an existing folder and the installed Chromium extension ID.')
    host=args.output.resolve()/'host.py'
    host.write_text('#!'+sys.executable+'\n'+(root/'extension/host.py').read_text().split('\n',1)[1]);host.chmod(0o700)
    host.with_suffix('.folder').write_text(str(args.folder.resolve()))
    for browser in ('chromium','firefox'):
        dest=args.output/('native-'+browser);dest.mkdir(exist_ok=True)
        m=dict(name='com.highhx.clipper',description='HIGHHXAPP clip folder',path=str(host),type='stdio')
        if browser=='firefox':m['allowed_extensions']=['clipper@highhx.app']
        else:m['allowed_origins']=['chrome-extension://'+args.extension_id+'/']
        (dest/'com.highhx.clipper.json').write_text(json.dumps(m,indent=2))
