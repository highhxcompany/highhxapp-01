"""Create DMG and flat PKG in a separate output directory. Never install the built app."""
import argparse
import os
from pathlib import Path
import plistlib
import subprocess
from tempfile import TemporaryDirectory

def run(*args):
    subprocess.run(list(map(str,args)),check=True)

def package(app,out,local=False):
    info=plistlib.loads((app/"Contents/Info.plist").read_bytes())
    store=info.get("HIGHHXDistribution")=="store"
    if info.get("HIGHHXFilterStaged"):raise ValueError("Cannot distribute an unsigned filter stage")
    if not local:
        run("codesign","--verify","--deep","--strict",app)
        if not os.environ.get("HIGHHX_INSTALLER_IDENTITY"):raise ValueError("Installer identity required")
        if not store and not os.environ.get("HIGHHX_NOTARY_KEYCHAIN_PROFILE"):raise ValueError("Notary profile required")
    out.mkdir(parents=True,exist_ok=True)
    base="HIGHHXAPP-"+info["CFBundleShortVersionString"]+("-local" if local else "")
    with TemporaryDirectory(dir=out) as tmp:
        tmp=Path(tmp);root=tmp/"volume";root.mkdir()
        run("ditto",app,root/"HIGHHXAPP.app")
        signing=[] if local else ["--sign",os.environ["HIGHHX_INSTALLER_IDENTITY"]]
        pkg=tmp/(base+".pkg")
        run("productbuild","--component",root/"HIGHHXAPP.app","/Applications",*signing,pkg)
        def finish(path):
            if not local and not store:
                run("xcrun","notarytool","submit",path,"--keychain-profile",os.environ["HIGHHX_NOTARY_KEYCHAIN_PROFILE"],"--wait")
                run("xcrun","stapler","staple",path)
                run("xcrun","stapler","validate",path)
            path.replace(out/path.name)
        finish(pkg)
        if store:return
        (root/"Applications").symlink_to("/Applications")
        dmg=tmp/(base+".dmg")
        try:
            run("hdiutil","create","-volname","HIGHHXAPP","-srcfolder",root,"-format","UDZO","-fs","HFS+",dmg)
        except subprocess.CalledProcessError:
            # A sandboxed builder may have no disk attachment service.
            dmg.unlink(missing_ok=True)
            raw=tmp/"volume.dmg"
            run("hdiutil","makehybrid","-hfs","-hfs-volume-name","HIGHHXAPP","-o",raw,root)
            run("hdiutil","convert",raw,"-format","UDZO","-o",dmg)
        run("hdiutil","verify",dmg)
        if not local:run("codesign","--timestamp","--sign",os.environ["HIGHHX_MAC_SIGNING_IDENTITY"],dmg)
        finish(dmg)

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("app",type=Path)
    p.add_argument("--output",type=Path,required=True)
    p.add_argument("--local",action="store_true")
    args=p.parse_args()
    package(args.app.resolve(),args.output.resolve(),args.local)
