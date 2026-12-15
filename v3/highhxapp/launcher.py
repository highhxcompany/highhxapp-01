"""Bounded Spotlight searches and explicit actions on returned paths."""
from collections import OrderedDict
from pathlib import Path
import os
import selectors
import subprocess
import sys
from threading import Lock
from time import monotonic
from uuid import uuid4

from .desktop_platform import DESKTOP


def spotlight(query, mode):
    if mode not in ("file","folder","content","app") or not 2 <= len(query) <= 160:
        raise ValueError("Enter 2–160 characters.")
    if any(ord(char)<32 for char in query):
        raise ValueError("Invalid search text.")
    # Keep input within a literal Spotlight attribute value.
    term = query.replace("\\","\\\\").replace('"','\\"').replace("*","\\*")
    attr = "kMDItemTextContent" if mode == "content" else "kMDItemFSName"
    predicate = f'{attr} == "*{term}*"cd'
    if mode == "app":
        predicate += ' && kMDItemContentType == "com.apple.application-bundle"'
    if mode == "folder":
        predicate += ' && kMDItemContentType == "public.folder"'
    command = ["/usr/bin/mdfind","-0",predicate]
    with subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
                          stdin=subprocess.DEVNULL) as process, selectors.DefaultSelector() as ready:
        ready.register(process.stdout,selectors.EVENT_READ)
        end = monotonic()+3
        pending = b""
        try:
            while monotonic()<end:
                if not ready.select(max(0,end-monotonic())):
                    break
                chunk = os.read(process.stdout.fileno(), 32768)
                if not chunk:
                    if process.wait(timeout=1):
                        raise ValueError("Spotlight search unavailable. Check indexing and access.")
                    return
                *entries,pending = (pending+chunk).split(b"\0")
                for raw in entries:
                    if raw:
                        yield Path(os.fsdecode(raw))
        finally:
            if process.poll() is None:
                process.kill()


class Launcher:
    def __init__(self):
        self.cache = OrderedDict()
        self.lock = Lock()

    @staticmethod
    def eligible(path, mode):
        if not path.is_absolute() or any(part.startswith(".") for part in path.parts):
            return False
        if path.resolve(strict=True)!=path or not os.access(path, os.R_OK):
            return False
        if mode == "app":
            return path.suffix==".app" and path.is_dir() and (path/"Contents/Info.plist").is_file()
        if mode == "folder":
            return path.is_dir() and path.suffix!=".app"
        return path.is_file()

    def search(self, query, mode):
        result=[]
        with_rows = spotlight(query, mode)
        try:
            for path in with_rows:
                try:
                    if not self.eligible(path,mode):
                        continue
                    stat=path.stat()
                except (OSError,RuntimeError):
                    continue
                key=uuid4().hex
                with self.lock:
                    self.cache[key]=(path,mode,stat.st_dev,stat.st_ino,monotonic()+300)
                    while len(self.cache)>256:
                        self.cache.popitem(last=False)
                result.append({"key":key,"path":str(path),"name":path.name,"modified":stat.st_mtime,
                               "size":stat.st_size if path.is_file() else None})
                if len(result)>=12:
                    break
        finally:
            with_rows.close()
        return result

    def action(self,data):
        if sys.platform!="darwin":
            raise ValueError("Spotlight requires macOS.")
        if data["action"] == "volume":
            operations = {
                "mute":"set volume with output muted",
                "unmute":"set volume without output muted",
                "up":"set volume output volume ((output volume of (get volume settings)) + 5)",
                "down":"set volume output volume ((output volume of (get volume settings)) - 5)",
            }
            script = operations.get(data.get("operation"))
            if not script:
                raise ValueError("Unknown volume control.")
            DESKTOP.execute(["/usr/bin/osascript", "-e", script])
            return {"ok":True}
        if data["action"]=="search":
            return self.search(data["query"].strip(),data["mode"])
        if data.get("confirm") is not True or data["action"] not in ("open","reveal"):
            raise ValueError("Confirm an open or reveal action.")
        with self.lock:
            entry=self.cache.get(data["key"])
        if not entry or monotonic()>entry[4]:
            raise ValueError("Search again to refresh this result.")
        path,mode,device,inode,_=entry
        stat=path.lstat()
        if (stat.st_dev,stat.st_ino)!=(device,inode) or not self.eligible(path,mode):
            raise ValueError("The selected item has changed.")
        if data["action"]=="reveal":
            DESKTOP.reveal(path)
        else:
            DESKTOP.open(path)
        return {"ok":True}
