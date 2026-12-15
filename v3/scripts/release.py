#!/usr/bin/env python3
"""Build portable workspace packages and generate signed release metadata."""

from argparse import ArgumentParser
from base64 import b64encode
from hashlib import sha256
import json
import os
from pathlib import Path
import subprocess
import sys
import tarfile
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
from highhxapp.package_contract import version

RELEASE=json.loads((ROOT/"highhxapp/resources/release.json").read_text())
VERSION=RELEASE["version"]
version(VERSION)

WINDOWS=b'@echo off\r\ncd /d "%~dp0"\r\nwhere py >nul 2>&1\r\nif errorlevel 1 (\r\n  python app.py --browser %*\r\n) else (\r\n  py -3 app.py --browser %*\r\n)\r\n'
LINUX=b'#!/bin/sh\nset -eu\ncd "$(dirname "$0")"\nexec python3 app.py --browser "$@"\n'


def sources(target):
    files=[ROOT/"app.py",ROOT/"pyproject.toml",ROOT/"CHANGELOG.md",ROOT/"BUILD_GUIDE.md"]
    files+=sorted(path for path in (ROOT/"highhxapp").rglob("*") if path.is_file() and "__pycache__" not in path.parts and not path.name.startswith("."))
    for path in files:
        if path.is_symlink():raise ValueError("Portable package input contains a symbolic link.")
        yield path.relative_to(ROOT).as_posix(),path.read_bytes(),0o644
    if target=="windows":
        yield "HIGHHXAPP.cmd",WINDOWS,0o644
    else:
        yield "highhxapp-launch",LINUX,0o755


def pack(target,out):
    out.mkdir(parents=True,exist_ok=True)
    folder="HIGHHXAPP-"+VERSION
    name=folder+"-"+target
    path=out/(name+(".zip" if target=="windows" else ".tar.gz"))
    if target=="windows":
        with ZipFile(path,"w",ZIP_DEFLATED,compresslevel=9) as archive:
            for name,data,mode in sources(target):
                entry=ZipInfo(folder+"/"+name,date_time=(2025,1,1,0,0,0))
                entry.external_attr=(0o100000|mode)<<16;entry.compress_type=ZIP_DEFLATED
                archive.writestr(entry,data)
    else:
        import gzip
        from io import BytesIO
        with path.open("wb") as out_file,gzip.GzipFile(filename="",fileobj=out_file,mode="wb",mtime=0) as compressed:
            with tarfile.open(fileobj=compressed,mode="w") as archive:
                for name,data,mode in sources(target):
                    entry=tarfile.TarInfo(folder+"/"+name)
                    entry.mode=mode;entry.size=len(data);entry.mtime=0
                    archive.addfile(entry,BytesIO(data))
    return path


def checksum(path):
    digest=sha256()
    with path.open("rb") as stream:
        for chunk in iter(lambda:stream.read(1024*1024),b""):digest.update(chunk)
    return digest.hexdigest()


def manifest(files,out,key):
    targets={}
    for target,file in files:
        path=Path(file)
        if not path.is_file():raise ValueError("Missing release artifact: "+str(path))
        targets[target]={"path":path.name,"sha256":checksum(path),"bytes":path.stat().st_size}
        path.with_name(path.name+".sha256").write_text(targets[target]["sha256"]+"  "+path.name+"\n",encoding="ascii")
    version_tag=VERSION
    description=(ROOT/"CHANGELOG.md").read_text(encoding="utf-8").split("## Unreleased",1)[-1].split("\n## ",1)[0].strip()[:6000]
    content={"schema":1,"product":"HIGHHXAPP","version":version_tag,"notes":description,"artifacts":targets}
    out.mkdir(parents=True,exist_ok=True)
    raw=json.dumps(content,ensure_ascii=False,separators=(",",":"),sort_keys=True)
    target=out/"latest.json"
    if key:
        result=subprocess.run(["openssl","dgst","-sha256","-sign",key],input=raw.encode(),capture_output=True,check=True,timeout=20)
        target.write_text(json.dumps({"artifact":raw,"signature":b64encode(result.stdout).decode("ascii")})+"\n",encoding="utf-8")
    else:
        target=out/"release-unsigned.json"
        target.write_text(raw+"\n",encoding="utf-8")
    return target


def main():
    parser=ArgumentParser()
    parser.add_argument("--output",type=Path,required=True)
    parser.add_argument("--portable",choices=["windows","linux"],action="append",default=[])
    parser.add_argument("--artifact",action="append",default=[],help="Platform target and artifact path separated by =")
    parser.add_argument("--universal", action="store_true")
    parser.add_argument("--macos",action="store_true",help="Build a local macOS app ZIP, using the configured Xcode SDK")
    parser.add_argument("--signing-key",help="PEM private key file for manifest signing")
    parser.add_argument("--expect-tag",help="Fail if the release metadata does not match this tag")
    args=parser.parse_args()
    if args.expect_tag and args.expect_tag not in (VERSION,"v"+VERSION):parser.error("Release tag does not match the application version.")
    artifacts=[(target,pack(target,args.output)) for target in args.portable]
    if args.macos:
        if os.environ.get("HIGHHX_FILTER_STAGE") == "1":
            parser.error("Unsigned network staging cannot be published. Use app.py --build-app for local staging.")
        if os.environ.get("HIGHHX_FILTER_PROVISIONING_PROFILE") and not os.environ.get("HIGHHX_NOTARY_KEYCHAIN_PROFILE"):
            parser.error("Network filter release packages require a notary keychain profile. Use --build-app for a local signed build.")
        if sys.platform!="darwin":parser.error("macOS packaging requires a macOS runner.")
        import platform
        target="macos-"+("universal" if args.universal else platform.machine())
        args.output.mkdir(parents=True,exist_ok=True)
        artifact=args.output.resolve()/("HIGHHXAPP-"+VERSION+"-"+target+".app.zip")
        with TemporaryDirectory() as work:
            app=Path(work)/"HIGHHXAPP.app"
            subprocess.run([sys.executable,str(ROOT/"app.py"),"--build-app",str(app),*(["--universal"] if args.universal else [])],check=True)
            notarize = os.environ.get("HIGHHX_NOTARY_KEYCHAIN_PROFILE")
            if notarize:
                from highhxapp.native_share_build import signing_identity
                if not signing_identity():
                    parser.error("Notarization requires a configured distribution signing identity.")
                staged = Path(work) / "for-notarization.zip"
                subprocess.run(["/usr/bin/ditto", "-c", "-k", "--keepParent", str(app), str(staged)], check=True)
                response = subprocess.check_output(["xcrun", "notarytool", "submit", str(staged), "--wait",
                                                    "--keychain-profile", notarize, "--output-format", "json"])
                if json.loads(response).get("status") != "Accepted":
                    raise ValueError("Apple did not accept the application for notarization.")
                subprocess.run(["xcrun", "stapler", "staple", str(app)], check=True)
                subprocess.run(["xcrun", "stapler", "validate", str(app)], check=True)
            subprocess.run(["/usr/bin/ditto","-c","-k","--keepParent",str(app),str(artifact)],check=True)
        artifacts.append((target,artifact))
    for pair in args.artifact:
        target,sep,file=pair.partition("=")
        if not sep or not target or not file:parser.error("--artifact requires TARGET=PATH.")
        artifacts.append((target,Path(file)))
    if not artifacts:parser.error("Choose at least one package to produce.")
    print(manifest(artifacts,args.output,args.signing_key))


if __name__=="__main__":
    main()
