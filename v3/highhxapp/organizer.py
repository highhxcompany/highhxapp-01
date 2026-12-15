"""Previewed, collision-safe file organization for a selected local directory."""
import ctypes
from datetime import datetime
import fnmatch
import json
import mimetypes
import os
from pathlib import Path
import plistlib
import shutil
import stat
from threading import Event, Lock, Thread
from time import time
from uuid import uuid4
import zipfile

from .disk_inventory import FileSample, file_digest, native_trash
from .local_database import LocalDatabase

TAGS = "com.apple.metadata:_kMDItemUserTags"
SCHEMA = [["""CREATE TABLE actions(
    id TEXT PRIMARY KEY, root TEXT NOT NULL, before TEXT NOT NULL, after TEXT NOT NULL,
    kind TEXT NOT NULL, oldtags TEXT, stamp TEXT NOT NULL, source TEXT NOT NULL,
    created REAL NOT NULL, undone INTEGER DEFAULT 0)""",
    """CREATE TABLE schedules(root TEXT PRIMARY KEY, rules TEXT, interval INTEGER,
    due REAL, detail TEXT, device INTEGER, inode INTEGER)"""]]


def identity(path):
    info = path.lstat()
    if (path.resolve(strict=True) != path or not stat.S_ISREG(info.st_mode)
            or info.st_nlink != 1 or info.st_uid != os.getuid()):
        raise ValueError("Only your regular, unlinked files are eligible.")
    return f"{info.st_dev}:{info.st_ino}:{info.st_size}:{info.st_mtime_ns}:{info.st_ctime_ns}"


def rename(source, destination):
    libc = ctypes.CDLL("/usr/lib/libSystem.B.dylib", use_errno=True)
    if libc.renamex_np(os.fsencode(source), os.fsencode(destination), 4):  # RENAME_EXCL
        raise OSError(ctypes.get_errno(), "Cannot move without overwriting.")


def component(name):
    if (not isinstance(name,str) or not name.strip() or name.startswith(".") or
            any(c in name for c in "/:\\\n\r\0") or len(name.encode())>255):
        raise ValueError("Choose a non-hidden name without path separators.")
    return name


def tags(path):
    if TAGS not in os.listxattr(path,follow_symlinks=False):
        return []
    return plistlib.loads(os.getxattr(path,TAGS,follow_symlinks=False))


def set_tags(path, value):
    if value:
        os.setxattr(path,TAGS,plistlib.dumps(value,fmt=plistlib.FMT_BINARY),follow_symlinks=False)
    elif TAGS in os.listxattr(path,follow_symlinks=False):
        os.removexattr(path,TAGS,follow_symlinks=False)


def matches(rule, path, item, duplicate):
    now=time()
    if not fnmatch.fnmatchcase(path.name.casefold(), (rule.get("pattern") or "*").casefold()):
        return False
    if item.st_size < int(rule.get("minimum") or 0) or now-item.st_mtime < int(rule.get("days") or 0)*86400:
        return False
    if rule.get("duplicate") and not duplicate:
        return False
    if rule.get("tag") and rule["tag"] not in [tag.split("\n")[0] for tag in tags(path)]:
        return False
    if rule.get("content"):
        fd=os.open(path,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
        with os.fdopen(fd,"rb") as source:
            text=source.read(2*1024*1024).decode("utf-8",errors="replace")
        if rule["content"].casefold() not in text.casefold():
            return False
    return True


class Organizer:
    def __init__(self, directory, validate):
        self.directory=directory
        self.validate=validate
        self.db=LocalDatabase(directory/"organizer.sqlite",SCHEMA)
        self.lock=Lock()
        self.pending={}
        self.ended=Event()
        self.thread=None

    def folder(self, value):
        root=Path(value).expanduser()
        if (not root.is_absolute() or root!=self.validate(root) or not root.is_dir()
                or root==Path.home().resolve() or root.is_relative_to(Path.home().resolve()/"Library")
                or any(part.startswith(".") for part in root.parts)
                or any(part.lower().endswith((".app",".bundle",".framework")) for part in root.parts)):
            raise ValueError("Choose a non-hidden personal folder outside Library.")
        return root

    def plan(self, data):
        root=self.folder(data["root"])
        rules=data["rules"]
        if not isinstance(rules,list) or not 1<=len(rules)<=50:
            raise ValueError("Use 1–50 ordered rules.")
        with self.db.transaction() as db:
            done={value for row in db.execute("SELECT source,stamp FROM actions WHERE root=?", (str(root),)) for value in row}
        files=[]; skipped=0
        with os.scandir(root) as listing:
            for entry in listing:
                if entry.name.startswith(".") or not entry.is_file(follow_symlinks=False):
                    continue
                if len(files)>=10000:
                    raise ValueError("Select a folder with up to 10,000 direct files.")
                files.append(Path(entry.path))
        seen=set(); plans=[]; reserved=set(); budget=2*1024**3
        duplicates=any(rule.get("duplicate") for rule in rules)
        for source in sorted(files):
            try:
                stamp=identity(source)
                info=source.lstat()
                duplicate=False
                if duplicates:
                    budget-=info.st_size
                    if budget<0:
                        raise ValueError("Duplicate checks support up to 2 GiB per folder.")
                    sample=FileSample(source,info.st_size,info.st_mtime_ns,(info.st_dev,info.st_ino))
                    digest=file_digest(sample,lambda:None)
                    duplicate=digest in seen
                    seen.add(digest)
                if stamp in done:
                    continue
                chain=[]; current=source
                for rule in rules:
                    if not matches(rule,source,info,duplicate):
                        continue
                    kind=rule["kind"]
                    category=(mimetypes.guess_type(current.name)[0] or "other").split("/")[0]
                    name=rule["target"].replace("{stem}",current.stem).replace("{ext}",current.suffix)
                    name=name.replace("{type}",category).replace("{date}",datetime.fromtimestamp(info.st_mtime).date().isoformat())
                    component(name)
                    if kind in ("copy","move","archive"):
                        folder=root/name
                        if folder.is_symlink() or folder.resolve()!=folder or (folder.exists() and not folder.is_dir()):
                            raise ValueError("Unsafe destination folder.")
                        target=folder/(current.name+(".zip" if kind=="archive" else ""))
                    elif kind=="rename":
                        target=current.with_name(name)
                    elif kind=="tag":
                        target=current
                    else:
                        raise ValueError("Unknown rule action.")
                    if kind!="tag" and (target in reserved or target.exists() or target.is_symlink()):
                        raise ValueError("Destination already exists or conflicts with another rule.")
                    chain.append({"kind":kind,"path":str(target),"tag":name if kind=="tag" else ""})
                    reserved.add(target)
                    if kind in ("move","rename"):
                        current=target
                    if not rule.get("chain"):
                        break
                if chain:
                    plans.append({"source":str(source),"stamp":stamp,"steps":chain})
                if len(plans)>=100:
                    break
            except (ValueError,OSError,plistlib.InvalidFileException) as error:
                if budget<0: raise
                skipped+=1
        token=uuid4().hex
        self.pending={key:item for key,item in self.pending.items() if item[0]>time()}
        if len(self.pending)>=12:
            self.pending.pop(next(iter(self.pending)))
        self.pending[token]=(time()+300,root,plans,rules)
        return {"id":token,"plans":plans,"skipped":skipped}

    def execute(self, token):
        review=self.pending.pop(token,None)
        if not review or review[0]<time():
            raise ValueError("Preview expired. Run another dry run.")
        _,root,plans,_=review
        self.folder(root)
        errors=[]; applied=0
        for entry in plans:
            source=Path(entry["source"])
            expected=entry["stamp"]
            try:
                for step in entry["steps"]:
                    if identity(source)!=expected:
                        raise ValueError("Source changed. Preview again.")
                    target=Path(step["path"])
                    if target.parent.resolve()!=target.parent or not target.is_relative_to(root):
                        raise ValueError("Destination changed.")
                    kind=step["kind"]
                    old=[]
                    if kind=="tag":
                        old=tags(source)
                        if step["tag"] in old:
                            continue
                        set_tags(source,old+[step["tag"]])
                    else:
                        target.parent.mkdir(mode=0o700,exist_ok=True)
                        if target.parent.resolve(strict=True)!=target.parent:
                            raise ValueError("Destination changed.")
                        if kind in ("move","rename"):
                            rename(source,target)
                        else:
                            with os.fdopen(os.open(source,os.O_RDONLY|os.O_NOFOLLOW),"rb") as incoming:
                                with os.fdopen(os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),"wb") as outgoing:
                                    if kind=="archive":
                                        with zipfile.ZipFile(outgoing,"w",zipfile.ZIP_DEFLATED) as archive:
                                            with archive.open(source.name,"w",force_zip64=True) as member:
                                                shutil.copyfileobj(incoming,member)
                                    else:
                                        shutil.copyfileobj(incoming,outgoing)
                    stamp=identity(target)
                    with self.db.transaction() as db:
                        db.execute("INSERT INTO actions VALUES (?,?,?,?,?,?,?,?,?,0)",
                                   (uuid4().hex,str(root),str(source),str(target),kind,json.dumps(old),stamp,expected,time()))
                    if kind in ("move","rename","tag"):
                        source,expected=target,stamp
                    applied+=1
            except (ValueError,OSError,plistlib.InvalidFileException) as error:
                errors.append(f"{source.name}: {error}")
        return {"applied":applied,"errors":errors}

    def undo(self,key):
        with self.db.transaction() as db:
            row=db.execute("SELECT * FROM actions WHERE id=? AND undone=0",(key,)).fetchone()
            if not row:
                raise ValueError("No reversible action found.")
            root=self.folder(row["root"])
            target,original=Path(row["after"]),Path(row["before"])
            if (not all(path.is_relative_to(root) and path.parent.resolve()==path.parent for path in (target,original))
                    or identity(target)!=row["stamp"]):
                raise ValueError("File changed. Undo more recent actions first.")
            if row["kind"]=="tag":
                set_tags(target,json.loads(row["oldtags"]))
            elif row["kind"] in ("move","rename"):
                rename(target,original)
            else:
                native_trash(target,target.lstat().st_ino)
            db.execute("UPDATE actions SET undone=1 WHERE id=?",(key,))
            if row["kind"] in ("move","rename","tag"):
                db.execute("UPDATE actions SET stamp=? WHERE stamp=? AND after=? AND undone=0",
                           (identity(original),row["source"],str(original)))
        return {"undone":True}

    def schedule(self,data):
        review=self.pending.get(data["id"])
        if not review or review[0]<time():
            raise ValueError("Preview the rules again before scheduling.")
        _,root,_,rules=review
        seconds=data["interval"]
        if seconds not in (60,3600,86400):
            raise ValueError("Choose a supported interval.")
        stat_info=self.folder(root).stat()
        with self.db.transaction() as db:
            db.execute("INSERT OR REPLACE INTO schedules VALUES (?,?,?,?,?,?,?)",
                       (str(root),json.dumps(rules),seconds,time()+seconds,"Waiting for first run",
                        stat_info.st_dev,stat_info.st_ino))
        return {"scheduled":True}

    def tick(self):
        with self.lock:
            with self.db.transaction() as db:
                due=db.execute("SELECT * FROM schedules WHERE due<=?",(time(),)).fetchall()
            for job in due:
                if self.ended.is_set():
                    return
                try:
                    root=self.folder(job["root"])
                    info=root.stat()
                    if (info.st_dev,info.st_ino)!=(job["device"],job["inode"]):
                        raise ValueError("The watched directory was replaced. Review it again.")
                    preview=self.plan({"root":str(root),"rules":json.loads(job["rules"])})
                    result=self.execute(preview["id"])
                    detail=f'{result["applied"]} actions, {preview["skipped"]} skipped. '+ ' '.join(result["errors"])[:400]
                except (OSError,ValueError,KeyError) as error:
                    detail=str(error)
                with self.db.transaction() as db:
                    db.execute("UPDATE schedules SET due=?,detail=? WHERE root=?",
                               (time()+job["interval"],detail,job["root"]))

    def start(self,log):
        if self.thread and self.thread.is_alive():
            return
        self.ended.clear()
        def run():
            while not self.ended.wait(15):
                if not self.db.path.exists():
                    continue
                try:
                    if self.directory.resolve()!=self.directory:
                        raise ValueError("Organizer storage changed.")
                    self.tick()
                except Exception as error:
                    log(error)
        self.thread=Thread(target=run,name="highhx-organization",daemon=True)
        self.thread.start()

    def close(self):
        self.ended.set()
        if self.thread:
            self.thread.join(timeout=4)

    def action(self,data):
        self.directory.mkdir(mode=0o700,parents=True,exist_ok=True)
        if self.directory.resolve()!=self.directory or self.directory.stat().st_uid!=os.getuid():
            raise ValueError("Private organizer storage unavailable.")
        with self.lock:
            if data["action"]=="schedules":
                with self.db.transaction() as db:
                    return [dict(row) for row in db.execute("SELECT * FROM schedules ORDER BY due")]
            if data["action"]=="preview":
                return self.plan(data)
            if data["action"]=="history":
                with self.db.transaction() as db:
                    return [dict(row) for row in db.execute("SELECT * FROM actions ORDER BY created DESC LIMIT 200")]
            if data.get("confirm") is not True:
                raise ValueError("Confirm the preview before applying changes.")
            if data["action"]=="schedule":
                return self.schedule(data)
            if data["action"]=="stop":
                with self.db.transaction() as db:
                    db.execute("DELETE FROM schedules WHERE root=?",(data["root"],))
                return {"stopped":True}
            if data["action"]=="apply":
                return self.execute(data["id"])
            if data["action"]=="undo":
                return self.undo(data["id"])
            raise ValueError("Unknown organizer action.")
