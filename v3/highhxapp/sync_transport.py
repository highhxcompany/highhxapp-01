"""Authenticated, integrity-checked snapshots for WebDAV and direct peers."""

from base64 import b64encode
from hashlib import sha256
from io import BytesIO
import re
from pathlib import Path, PurePosixPath
from tempfile import NamedTemporaryFile
from urllib.error import HTTPError
from urllib.parse import urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener
from zipfile import BadZipFile, ZipFile, ZIP_DEFLATED
import os
import shutil
import stat

ARCHIVE_LIMIT=48*1024*1024
TRANSPORT_LIMIT=66*1024*1024
RECOVERY=".highhx-sync-recovery"


class StrictRedirects(HTTPRedirectHandler):
    def redirect_request(self,req,fp,code,msg,headers,newurl):
        return None


def encryption(key):
    try:
        from cryptography.fernet import Fernet, InvalidToken
    except ImportError as exc:
        raise ValueError("Install encrypted sync support with python3 -m pip install cryptography.") from exc
    try:return Fernet(key.encode("ascii")),InvalidToken
    except (ValueError,TypeError) as exc:raise ValueError("Enter a valid Fernet encryption key.") from exc


def generate_key():
    try:
        from cryptography.fernet import Fernet
    except ImportError as exc:
        raise ValueError("Install encrypted sync support with python3 -m pip install cryptography.") from exc
    return Fernet.generate_key().decode("ascii")


def safe_member(name):
    p=PurePosixPath(name)
    if not p.parts or p.is_absolute() or "\\" in name or "\0" in name or len(name)>2048:
        raise ValueError("Snapshot contains an unsafe relative path.")
    for index,part in enumerate(p.parts):
        if part==".." or part.startswith(".") and not (index==0 and part==RECOVERY):
            raise ValueError("Snapshot contains an unsafe relative path.")
    if not (p.parts[0] in ("_assets",RECOVERY) or p.suffix.lower() in (".md",".canvas")):
        raise ValueError("Snapshot contains an unsupported file.")
    return p


def pack(root):
    data=BytesIO()
    count,total=0,0
    with ZipFile(data,"w",ZIP_DEFLATED,compresslevel=3) as archive:
        for path in root.rglob("*"):
            if path.is_symlink() or not path.is_file():continue
            name=path.relative_to(root).as_posix()
            safe_member(name)
            total+=path.stat().st_size;count+=1
            if total>ARCHIVE_LIMIT or count>5000:
                raise ValueError("Remote sync supports up to 48 MiB and 5,000 selected files.")
            archive.write(path,name)
    return data.getvalue()


def unpack(data,root):
    total=0
    checked=set()
    try:
        with ZipFile(BytesIO(data)) as archive:
            infos=archive.infolist()
            if len(infos)>5000:raise ValueError("Snapshot contains too many files.")
            for info in infos:
                member=safe_member(info.filename)
                if member in checked or info.is_dir() or stat.S_ISLNK(info.external_attr>>16):
                    raise ValueError("Snapshot contains duplicate, directory, or linked entries.")
                checked.add(member)
                total+=info.file_size
                if total>ARCHIVE_LIMIT:raise ValueError("Snapshot exceeds the expanded size limit.")
                target=root.joinpath(*member.parts)
                target.parent.mkdir(parents=True,exist_ok=True)
                with archive.open(info) as source,target.open("xb") as output:
                    shutil.copyfileobj(source,output,1024*1024)
    except (BadZipFile,RuntimeError) as exc:
        raise ValueError("Remote sync snapshot is invalid.") from exc


class SnapshotEndpoint:
    def __init__(self,config,secret,key):
        self.url=config["url"]
        address=urlsplit(self.url)
        if address.scheme!="https" or not address.hostname or address.username is not None or address.password is not None or address.fragment or address.query:
            raise ValueError("Use an HTTPS snapshot URL without embedded credentials or query parameters.")
        if not secret or any(ch in secret for ch in "\r\n\0"):raise ValueError("Enter a valid remote sync credential.")
        user=config.get("user","")
        self.authorization=("Basic "+b64encode((user+":"+secret).encode()).decode()) if config["provider"]=="webdav" else "Bearer "+secret
        self.fernet,self.invalid=encryption(key)
        self.opener=build_opener(StrictRedirects())

    def operation(self,method,body=None,etag=None):
        headers={"Authorization":self.authorization,"Accept":"application/octet-stream","User-Agent":"HIGHHXAPP sync"}
        if method=="PUT":
            headers["Content-Type"]="application/octet-stream"
            if etag:
                headers["If-Match"]=etag
            else:
                headers["If-None-Match"]="*"
        try:
            with self.opener.open(Request(self.url,data=body,headers=headers,method=method),timeout=60) as response:
                result=response.read(TRANSPORT_LIMIT+1 if method=="GET" else 4096)
                if len(result)>TRANSPORT_LIMIT:raise ValueError("Encrypted snapshot exceeds the download limit.")
                return result,response.headers.get("ETag")
        except HTTPError as error:
            if method=="GET" and error.code==404:return None,None
            if error.code in (409,412):
                raise ValueError("The remote snapshot changed. Retry to reconcile the newest remote version.") from error
            raise ValueError(f"Snapshot server returned HTTP {error.code}.") from error
        except OSError as error:
            raise ValueError("Could not reach the authenticated snapshot server.") from error

    def download(self,root):
        token,etag=self.operation("GET")
        if token is None:return None
        if not etag or not re.fullmatch(r'"[^"\r\n]{1,250}"',etag):
            raise ValueError("The snapshot server must return a strong ETag.")
        try:data=self.fernet.decrypt(token)
        except self.invalid as exc:raise ValueError("Snapshot authenticity verification failed. Check the encryption key.") from exc
        unpack(data,root)
        return etag

    def upload(self,root,etag):
        payload=self.fernet.encrypt(pack(root))
        if len(payload)>TRANSPORT_LIMIT:raise ValueError("Encrypted snapshot exceeds the upload limit.")
        self.operation("PUT",payload,etag)
