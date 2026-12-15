"""Signed release manifests and safe archive staging for native updates."""

from hashlib import sha256
from pathlib import Path, PurePosixPath
from urllib.parse import urlsplit, urljoin
from urllib.request import Request, build_opener
from zipfile import ZipFile
import json
import os
import platform
import re
import shutil
import stat
import subprocess

from highhxapp.package_registry import NoRedirects
from highhxapp.package_signing import fingerprint, verify
from highhxapp.package_contract import version


class SignedRelease:
    def __init__(self,url,key):
        origin=urlsplit(url)
        if origin.scheme!="https" or not origin.hostname or origin.username is not None or origin.password is not None:
            raise ValueError("Use an HTTPS release manifest URL.")
        self.url=url;self.origin=origin.netloc
        self.key=key
        fingerprint(key)
        self.opener=build_opener(NoRedirects())

    def address(self,value):
        url=urljoin(self.url,value)
        parsed=urlsplit(url)
        if parsed.scheme!="https" or parsed.netloc!=self.origin or parsed.username is not None or parsed.password is not None:
            raise ValueError("Update artifact must use the signed manifest's HTTPS origin.")
        return url

    def open(self,url,timeout=45):
        return self.opener.open(Request(url,headers={"User-Agent":"HIGHHXAPP updater"}),timeout=timeout)

    def fetch(self):
        with self.open(self.url,8) as response:raw=response.read(240001)
        if len(raw)>240000:raise ValueError("Release manifest exceeds the size limit.")
        envelope=json.loads(raw);artifact=envelope["artifact"]
        verify(self.key,envelope["signature"],artifact.encode())
        manifest=json.loads(artifact)
        if manifest.get("schema")!=1 or manifest.get("product")!="HIGHHXAPP":raise ValueError("Unsupported release manifest.")
        version(manifest["version"])
        targets=manifest["artifacts"]
        if not isinstance(targets,dict):raise ValueError("Invalid release artifacts.")
        target=targets.get("macos-"+platform.machine().lower()) or targets.get("macos-universal")
        if not target:return {**manifest,"target":None}
        checksum=target["sha256"]
        if not re.fullmatch(r"[a-f0-9]{64}",checksum) or type(target["bytes"]) is not int or not 1<=target["bytes"]<=450*1024*1024:
            raise ValueError("Invalid signed release artifact size or checksum.")
        return {**manifest,"target":{"url":self.address(target["path"]),"sha256":checksum,"bytes":target["bytes"]}}

    def download(self, info, path):
        digest = sha256()
        total = 0
        created = False
        try:
            with self.open(info["url"], 50) as source, path.open("xb") as output:
                created = True
                for chunk in iter(lambda: source.read(1024 * 1024), b""):
                    total += len(chunk)
                    if total > info["bytes"]:
                        raise ValueError("Update exceeded the signed size limit.")
                    digest.update(chunk)
                    output.write(chunk)
            if total != info["bytes"] or digest.hexdigest() != info["sha256"]:
                raise ValueError("The update did not match its signed size and checksum.")
        except (OSError, ValueError):
            if created:
                path.unlink(missing_ok=True)
            raise


def extract_bundle(archive_path,destination):
    with ZipFile(archive_path) as archive:
        entries=archive.infolist()
        if len(entries)>120000 or sum(entry.file_size for entry in entries)>2*1024*1024*1024:
            raise ValueError("Update bundle exceeds extraction limits.")
        mappings={}
        links={}
        for entry in entries:
            path=PurePosixPath(entry.filename)
            if path.parts and path.parts[0]=="__MACOSX":continue
            if (not path.parts or path.is_absolute() or "\\" in entry.filename or any(part==".." for part in path.parts)
                    or "\0" in entry.filename or not path.parts[0].endswith(".app")):
                raise ValueError("Update archive contains unsafe or unrelated paths.")
            folded=path.as_posix().casefold()
            if folded in mappings:raise ValueError("Update archive contains duplicate paths.")
            mappings[folded]=(path,entry)
            mode=entry.external_attr>>16
            if stat.S_ISLNK(mode):
                if entry.file_size>2048:raise ValueError("Update archive contains an invalid symbolic link.")
                value=archive.read(entry).decode("utf-8")
                target=PurePosixPath(value)
                if target.is_absolute() or "\\" in value or "\0" in value:
                    raise ValueError("Update contains an escaping symbolic link.")
                levels=list(path.parent.parts)
                for part in target.parts:
                    if part=="..":
                        if len(levels)<=1:raise ValueError("Update contains an escaping symbolic link.")
                        levels.pop()
                    elif part!=".":levels.append(part)
                links[path]=value
            elif stat.S_IFMT(mode) not in (0,stat.S_IFREG,stat.S_IFDIR):
                raise ValueError("Update archive contains a special file.")
        bundles={path.parts[0] for path,_ in mappings.values()}
        if len(bundles)!=1:raise ValueError("Update archive must contain exactly one application bundle.")
        for path,entry in mappings.values():
            if any(parent in links for parent in path.parents):raise ValueError("Update archive attempts to write through a symbolic link.")
            if path in links:continue
            target=destination.joinpath(*path.parts)
            if entry.is_dir():target.mkdir(parents=True,exist_ok=True);continue
            target.parent.mkdir(parents=True,exist_ok=True)
            with target.open("xb") as output,archive.open(entry) as source:shutil.copyfileobj(source,output,1024*1024)
            target.chmod((entry.external_attr>>16)&0o777 or 0o644)
        for path,value in links.items():
            target=destination.joinpath(*path.parts);target.parent.mkdir(parents=True,exist_ok=True)
            target.symlink_to(value)
        bundle=destination/next(iter(bundles))
        for path in links:
            target=destination.joinpath(*path.parts)
            if not target.resolve().is_relative_to(bundle.resolve()):
                raise ValueError("The update contains an escaping link chain.")
        return bundle


SWAP = r"""#!/bin/bash
set -u
PID="$1"
APP="$2"
NEXT="$3"
BACK="$4"
MODE="$5"
if kill -0 "$PID" 2>/dev/null; then
    kill "$PID" 2>/dev/null || exit 1
    for _ in $(seq 1 60); do kill -0 "$PID" 2>/dev/null || break; sleep 0.2; done
    if kill -0 "$PID" 2>/dev/null; then exit 1; fi
fi
if ! mv "$APP" "$BACK"; then exit 1; fi
if mv "$NEXT" "$APP"; then
    if [ "$MODE" = update ]; then rmdir "$(dirname "$NEXT")" 2>/dev/null || true; fi
    [ -n "${JOT_NO_RELAUNCH:-}" ] || open "$APP"
else
    mv "$BACK" "$APP"
    [ -n "${JOT_NO_RELAUNCH:-}" ] || open "$APP"
    exit 1
fi
"""


def swap_app(current,replacement,path,pid,mode="update"):
    if pid<2 or not replacement.is_dir() or replacement.is_symlink():
        raise ValueError("The native update target is unavailable.")
    previous=current.parent/(current.name+".previous-"+os.urandom(6).hex())
    script=path/"swap.sh";script.write_text(SWAP,encoding="utf-8");script.chmod(0o700)
    subprocess.Popen(["/bin/bash",str(script),str(pid),str(current),str(replacement),str(previous),mode],
                     start_new_session=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,stdin=subprocess.DEVNULL)
