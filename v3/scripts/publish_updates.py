"""Prepare public release files. No uploads, private keys or store authentication here."""
import argparse
import hashlib
from html import escape
import json
import os
from pathlib import Path
import plistlib
import re
import shutil
import subprocess
from urllib.parse import urlparse
import xml.etree.ElementTree as ET
from zipfile import ZipFile

ROOT=Path(__file__).resolve().parents[1]
SP="http://www.andymatuschak.org/xml-namespaces/sparkle"
ET.register_namespace("sparkle",SP)


def notes():
    changelog=(ROOT/"CHANGELOG.md").read_text()
    return changelog.split("## Unreleased",1)[-1].split("\n## ",1)[0].strip()[:12000]


def publish(args):
    url=urlparse(args.base)
    if url.scheme!="https" or not url.hostname or url.username is not None or url.query or url.fragment:
        raise ValueError("Specify a public HTTPS channel directory")
    out=args.output/args.channel
    out.mkdir(parents=True,exist_ok=True)
    if not re.fullmatch(r'[A-Za-z0-9._-]+',args.file.name):raise ValueError("Unsafe artifact name")
    artifact=out/args.file.name
    if args.file.resolve()!=artifact.resolve():shutil.copyfile(args.file,artifact)
    address=args.base.rstrip("/")+"/"+artifact.name
    body=notes()
    (out/"release-notes.md").write_text(body)
    if artifact.suffix==".apk":
        tools=Path(os.environ["ANDROID_HOME"])/"build-tools/36.0.0"
        subprocess.run([tools/"apksigner","verify",artifact],check=True)
        package=subprocess.check_output([tools/"aapt","dump","badging",artifact],text=True)
        code=re.search("name='com.highhx.app.direct' versionCode='([0-9]+)'",package)
        if not code or "application-debuggable" in package:raise ValueError("Use a signed direct release APK")
        data={"versionCode":int(code[1]),"apk":address,"notes":body,"sha256":hashlib.sha256(artifact.read_bytes()).hexdigest()}
        (out/"android.json").write_text(json.dumps(data))
        return
    with ZipFile(artifact) as archive:
        info=plistlib.loads(archive.read("HIGHHXAPP.app/Contents/Info.plist"))
    if info.get("HIGHHXDistribution")!="direct" or info.get("HIGHHXFilterStaged"):raise ValueError("Expected direct release build")
    feedkey={"stable":"SUFeedURL","beta":"HIGHHXBetaFeed","nightly":"HIGHHXNightlyFeed"}[args.channel]
    if info.get(feedkey)!=args.base.rstrip("/")+"/appcast.xml":raise ValueError("Appcast URL differs from bundle configuration")
    signer=os.environ["HIGHHX_SIGN_UPDATE"]
    sig=subprocess.check_output([signer,artifact],text=True)
    signature=re.search(r'sparkle:edSignature="([^"]+)"',sig)
    if not signature:raise ValueError("Sparkle signing failed")
    xml=ET.Element("rss",version="2.0");channel=ET.SubElement(xml,"channel")
    ET.SubElement(channel,"title").text="HIGHHXAPP "+args.channel
    ET.SubElement(channel,"{"+SP+"}bundleIdentifier").text=info["CFBundleIdentifier"]
    item=ET.SubElement(channel,"item")
    ET.SubElement(item,"title").text=info["CFBundleShortVersionString"]
    for name,field in (("version","CFBundleVersion"),("shortVersionString","CFBundleShortVersionString"),("minimumSystemVersion","LSMinimumSystemVersion")):
        ET.SubElement(item,"{"+SP+"}"+name).text=info[field]
    ET.SubElement(item,"description").text="<pre>"+escape(body)+"</pre>"
    ET.SubElement(item,"enclosure",{"url":address,"type":"application/octet-stream","length":str(artifact.stat().st_size),"{"+SP+"}edSignature":signature[1]})
    stage=out/"pending.xml"
    ET.ElementTree(xml).write(stage,encoding="utf-8",xml_declaration=True)
    before=stage.read_bytes()
    subprocess.run([signer,stage],check=True)
    if stage.read_bytes()==before:raise ValueError("Install Sparkle sign_update with signed-feed support")
    stage.replace(out/"appcast.xml")

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("file",type=Path)
    p.add_argument("--base",required=True)
    p.add_argument("--output",required=True,type=Path)
    p.add_argument("--channel",required=True,choices=["stable","beta","nightly"])
    publish(p.parse_args())
