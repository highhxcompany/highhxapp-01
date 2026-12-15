"""A scoped notes API for the offline mobile companion."""

from base64 import b64decode,b64encode
from hashlib import sha256
from hmac import compare_digest
import os
from pathlib import Path
import re
from threading import RLock
from uuid import uuid4

from highhxapp.storage import NOTE_WRITES, write_atomic, split_meta, join_meta, snapshot

MAX_NOTE=800000
MAX_ATTACHMENT=2*1024*1024
ASSET_LINK=re.compile(r"\]\((?:\.\./)*_assets/([A-Za-z0-9_.-]+)\)")


class MobileVault:
    def __init__(self,root,folder,secret):
        self.root=root.resolve()
        self.folder=(self.root/folder).resolve()
        if (not folder or not self.folder.is_dir() or self.folder==self.root or not self.folder.is_relative_to(self.root)
                or any(piece.startswith((".","_")) for piece in self.folder.relative_to(self.root).parts)):
            raise ValueError("Set HIGHHX_MOBILE_FOLDER to a visible folder inside this vault.")
        if len(secret)<32 or not secret.isascii() or any(ch.isspace() for ch in secret):
            raise ValueError("Set HIGHHX_MOBILE_TOKEN to a random bearer token of at least 32 characters.")
        self.token_hash=sha256(secret.encode()).digest()
        self.lock=RLock()

    def authorized(self,header):
        if not header.startswith("Bearer ") or len(header)>512:return False
        return compare_digest(self.token_hash,sha256(header[7:].encode()).digest())

    def note(self,supplied):
        path=Path(supplied)
        if path.is_absolute() or not path.parts or any(part.startswith((".","_")) for part in path.parts):
            raise ValueError("Choose a note within the mobile workspace.")
        file=self.folder/path
        if file.resolve()!=file or file.suffix.lower()!=".md" or not file.is_file():
            raise ValueError("This mobile note is unavailable.")
        return file

    @staticmethod
    def read(file):
        with file.open("rb") as handle:raw=handle.read(MAX_NOTE+1)
        if len(raw)>MAX_NOTE:raise ValueError("This note exceeds the mobile editor size limit.")
        return raw.decode("utf-8"),sha256(raw).hexdigest()

    def items(self):
        result=[]
        for directory,folders,files in os.walk(self.folder,followlinks=False):
            parent=Path(directory)
            folders[:]=[name for name in folders if not name.startswith((".","_")) and not (parent/name).is_symlink()]
            for name in files:
                path=parent/name
                if name.startswith((".", "_")) or path.suffix.lower()!=".md" or path.is_symlink() or not path.is_file():
                    continue
                try:
                    st=path.stat()
                except FileNotFoundError:
                    continue
                if st.st_size>MAX_NOTE:continue
                result.append({"path":path.relative_to(self.folder).as_posix(),"title":path.stem,"updated":st.st_mtime})
                if len(result)>=3000:return sorted(result,key=lambda item:-item["updated"])
        return sorted(result,key=lambda item:-item["updated"])

    def store_attachment(self,target,data,revision):
        name=data["name"]
        if not isinstance(name,str) or "/" in name or "\\" in name:raise ValueError("Invalid attachment name.")
        suffix=Path(name).suffix.lower()
        if suffix not in (".png",".jpg",".jpeg",".gif",".webp",".pdf",".txt",".csv",".md"):
            raise ValueError("Choose an image, PDF, or supported text attachment.")
        blob=b64decode(data["data"],validate=True)
        if len(blob)>MAX_ATTACHMENT:raise ValueError("Mobile attachments are limited to 2 MiB.")
        safe=re.sub(r"[^A-Za-z0-9_.-]+","_",Path(name).stem).strip("._")[:80] or "attachment"
        label=safe+suffix
        assets=self.root/"_assets"
        if assets.is_symlink():raise ValueError("Vault attachments must use a regular local folder.")
        assets.mkdir(exist_ok=True)
        raw,current=self.read(target)
        if current!=revision:raise ValueError("The note changed. Sync before attaching a file.")
        stored=safe+"-"+uuid4().hex[:12]+suffix
        final=assets/stored
        fd=os.open(final,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
        try:
            with os.fdopen(fd,"wb") as stream:stream.write(blob)
            body,properties=split_meta(raw)
            relative="../"*len(target.relative_to(self.root).parent.parts)+"_assets/"+stored
            prefix="!" if suffix in (".png",".jpg",".jpeg",".gif",".webp") else ""
            updated=body.rstrip()+"\n\n"+prefix+"["+label+"]("+relative+")\n"
            result=self.store_note(target,raw,updated,properties)
        except BaseException:
            final.unlink(missing_ok=True);raise
        return result

    @staticmethod
    def store_note(file,raw,content,properties):
        if not isinstance(content,str) or len(content.encode("utf-8"))>MAX_NOTE or "\0" in content:
            raise ValueError("Mobile Markdown is limited to 800 KB.")
        updated=join_meta(content,properties,original=raw)
        if len(updated.encode())>MAX_NOTE:raise ValueError("The note and its metadata exceed the mobile size limit.")
        if file.read_text(encoding="utf-8")!=raw:
            raise ValueError("The note changed while saving. Reload before trying again.")
        snapshot(file,raw);write_atomic(file,updated)
        return {"content":content,"revision":sha256(updated.encode()).hexdigest()}

    def action(self,data):
        action=data.get("action")
        with self.lock, NOTE_WRITES:
            if action=="list":return {"notes":self.items()}
            if action=="new":
                key=data.get("key","")
                if not re.fullmatch(r"[a-f0-9]{32}",key):raise ValueError("Invalid mobile note creation key.")
                title=str(data.get("title","")).strip()
                if not title or len(title)>160 or any(character in title for character in "\n\r\0"):raise ValueError("Enter a note title.")
                safe=re.sub(r"[^\w .-]+","_",title).strip("._ ")[:70] or "Note"
                file=self.folder/(safe+" - "+key[:12]+".md")
                if file.is_symlink() or file.exists() and not file.is_file():
                    raise ValueError("The mobile note destination must be a regular vault file.")
                if not file.exists():
                    write_atomic(file,title+"\n")
                raw,revision=self.read(file)
                return {"path":file.name,"content":split_meta(raw)[0],"revision":revision}
            file=self.note(data["path"])
            raw,revision=self.read(file)
            content,properties=split_meta(raw)
            if action=="read":return {"content":content,"revision":revision}
            if action=="save":
                incoming=data["content"]
                if incoming==content:return {"content":content,"revision":revision}
                if data.get("revision")!=revision:return {"conflict":True,"content":content,"revision":revision}
                return self.store_note(file,raw,incoming,properties)
            if action=="attach":return self.store_attachment(file,data,data.get("revision"))
            if action=="attachment":
                name=data["name"]
                if name not in ASSET_LINK.findall(content):
                    raise ValueError("The requested attachment is outside the active note.")
                base=self.root/"_assets"
                path=base/name
                if base.is_symlink() or path.resolve()!=path or not path.is_file() or path.stat().st_size>MAX_ATTACHMENT:
                    raise ValueError("The requested attachment is unavailable.")
                return {"name":name,"data":b64encode(path.read_bytes()).decode()}
        raise ValueError("Unknown mobile workspace action.")
