"""Local owner-only cleanup. Only reviewed file identities can be scheduled."""
from contextlib import closing
import ctypes
import json
import os
from pathlib import Path
import shutil
import sqlite3
import subprocess
import sys
from threading import Event, Lock, Thread
from time import time
from uuid import uuid4

from .cleaner_apps import allowed_install_folder, app_action
from .disk_inventory import cleanup_locations, native_trash, review_item, temporary_root


def cleanup_root(root):
    return any(root.is_relative_to(base) for base in cleanup_locations().values())


def scan_root(value, validate):
    path = Path(value).expanduser().resolve()
    if temporary_root() and path.is_relative_to(temporary_root()):
        return path
    return validate(value)


class Cleaner:
    def __init__(self, directory, log):
        self.directory = directory
        self.log = log
        self.stop = Event()
        self.worker = None
        self.latest = None
        self.guard = Lock()

    def database(self):
        self.directory.mkdir(mode=0o700, parents=True, exist_ok=True)
        dbfile = self.directory / "actions.sqlite3"
        if (self.directory.resolve() != self.directory or self.directory.stat().st_uid != os.getuid()
                or self.directory.stat().st_mode & 0o022 or dbfile.is_symlink()):
            raise ValueError("Cleanup history requires a private local directory.")
        db = sqlite3.connect(dbfile, timeout=5)
        db.row_factory = sqlite3.Row
        db.execute("""CREATE TABLE IF NOT EXISTS actions(
            id TEXT PRIMARY KEY, original TEXT, inode TEXT, device TEXT,
            destination TEXT, state TEXT, updated REAL, due REAL, sample TEXT, message TEXT)""")
        return db

    def remember(self, key, root, samples):
        # Keep the full file list only for the current cleanup scan, never in job history.
        self.latest = key, root, {sample.path.relative_to(root).as_posix(): sample
                                  for sample in sorted(samples, key=lambda x: -x.size)}

    def current(self, key):
        current = self.latest
        if not current or current[0] != key:
            raise ValueError("Scan this folder again to refresh the full cleanup list.")
        return current[1:]

    def page(self, data):
        root, items = self.current(data["id"])
        start = max(0, int(data.get("offset", 0)))
        term = data.get("query", "").casefold()
        age = max(0, int(data.get("days", 0)))
        cutoff = time() - age * 86400
        matches = [item for name, item in items.items()
                   if term in name.casefold() and item.modified / 1e9 <= cutoff]
        return {"total": len(matches), "items": [item.export(root) for item in matches[start:start+50]]}

    def selected(self, data):
        root, items = self.current(data["id"])
        paths = data["paths"]
        if not isinstance(paths, list) or not 1 <= len(paths) <= 50 or len(set(paths)) != len(paths):
            raise ValueError("Select between one and 50 distinct files.")
        return [{"root": str(root), "largest": [items[name].export(root)], "oldest": [],
                 "duplicates": [], "relative": name} for name in paths]

    def record(self, path, info, due=None, report=None):
        key = uuid4().hex
        with closing(self.database()) as db, db:
            db.execute("INSERT INTO actions VALUES(?,?,?,?,?,?,?,?,?,?)",
                       (key, str(path), str(info.st_ino), str(info.st_dev), None,
                        "scheduled" if due else "moving", time(), due, json.dumps(report), ""))
        return key

    def update(self, key, state, message="", destination=None):
        with closing(self.database()) as db, db:
            db.execute("""UPDATE actions SET state=?, updated=?, message=?,
                       destination=COALESCE(?,destination),sample=NULL WHERE id=?""",
                       (state, time(), message[:500], destination, key))

    def move(self, path, inode, key=None):
        info = path.lstat()
        if path.resolve(strict=True) != path or info.st_ino != inode:
            raise ValueError("The selected item changed.")
        key = key or self.record(path, info)
        try:
            result = native_trash(path, inode)
        except (OSError, ValueError, subprocess.SubprocessError) as error:
            self.update(key, "check Trash", str(error))
            raise ValueError(f"Check Finder Trash before retrying. {error}") from error
        self.update(key, "trashed", destination=result["destination"])
        return {"trashed": str(path), "id": key}

    def submit(self, data):
        if data.get("confirm") is not True:
            raise ValueError("Confirm the reviewed selection.")
        due = data.get("due")
        if due is not None and (type(due) not in (int, float) or not time() < due <= time()+366*86400):
            raise ValueError("Choose a future date within one year.")
        reports = self.selected(data)
        results = []
        with self.guard:
            for report in reports:
                try:
                    path, inode = review_item(report, report["relative"])
                    if due is None:
                        self.move(path, inode)
                    else:
                        info = path.lstat()
                        if info.st_ino != inode:
                            raise ValueError("File changed.")
                        self.record(path, info, due, report)
                    results.append({"path":str(path), "ok":True})
                except (ValueError, OSError) as error:
                    results.append({"path":report["relative"], "error":str(error)})
        return {"results":results}

    def run_due(self):
        with self.guard, closing(self.database()) as db:
            for row in db.execute("SELECT * FROM actions WHERE state='scheduled' AND due<=?", (time(),)).fetchall():
                if self.stop.is_set():
                    break
                with db:
                    if not db.execute("UPDATE actions SET state='moving' WHERE id=? AND state='scheduled'",
                                      (row["id"],)).rowcount:
                        continue
                try:
                    report = json.loads(row["sample"])
                    path, inode = review_item(report, report["relative"])
                    if str(path) != row["original"] or str(inode) != row["inode"]:
                        raise ValueError("Selection changed.")
                    self.move(path, inode, row["id"])
                except (ValueError, OSError, KeyError, TypeError) as error:
                    self.update(row["id"], "review required", str(error))

    def start(self):
        if sys.platform != "darwin" or self.worker and self.worker.is_alive():
            return
        self.stop.clear()

        def work():
            while not self.stop.wait(30):
                if not (self.directory / "actions.sqlite3").is_file():
                    continue
                try:
                    self.run_due()
                except (OSError, ValueError, sqlite3.Error) as error:
                    self.log(error)
        self.worker = Thread(target=work, daemon=True, name="highhx-cleanup")
        self.worker.start()

    def close(self):
        self.stop.set()
        if self.worker:
            self.worker.join(timeout=5)

    def restore(self, row):
        original = Path(row["original"])
        source = Path(row["destination"])
        parent = original.parent
        if (source.parent != Path.home().resolve() / ".Trash" or source.resolve(strict=True) != source
                or parent.resolve(strict=True) != parent or not original.is_absolute()
                or ".." in original.parts or not (cleanup_root(parent) or allowed_install_folder(parent))):
            raise ValueError("Use Finder Put Back for this location.")
        info = source.lstat()
        if (str(info.st_dev), str(info.st_ino)) != (row["device"], row["inode"]):
            raise ValueError("The Trash item changed. Inspect it in Finder.")
        # RENAME_EXCL fails atomically if another file now occupies the original name.
        libc = ctypes.CDLL("/usr/lib/libSystem.B.dylib", use_errno=True)
        if libc.renamex_np(os.fsencode(source), os.fsencode(original), 4):
            raise OSError(ctypes.get_errno(), "Cannot restore without overwriting. Use Finder Put Back.")
        self.update(row["id"], "restored")
        return {"restored":str(original)}

    def action(self, data):
        if sys.platform != "darwin":
            raise ValueError("This cleanup adapter requires macOS.")
        action = data["action"]
        if action == "volumes":
            volumes = []
            for root in [Path.home().resolve(), *Path("/Volumes").glob("*")]:
                if root.is_symlink() or not root.is_dir():
                    continue
                try:
                    usage = shutil.disk_usage(root)
                    volumes.append({"name": "Home volume" if root == Path.home().resolve() else root.name,
                                    "path": str(root), "total": usage.total, "used": usage.used,
                                    "free": usage.free})
                except OSError:
                    continue
            return volumes
        if action == "page":
            return self.page(data)
        if action == "submit":
            return self.submit(data)
        if action == "history":
            with closing(self.database()) as db:
                return [dict(row) for row in db.execute("""SELECT id,original,state,updated,due,message
                    FROM actions ORDER BY state='scheduled' DESC,updated DESC""")]
        if action in ("cancel", "restore"):
            if data.get("confirm") is not True:
                raise ValueError("Confirm this action.")
            with self.guard, closing(self.database()) as db, db:
                row = db.execute("SELECT * FROM actions WHERE id=?", (data["id"],)).fetchone()
                if row and action == "cancel" and row["state"] == "scheduled":
                    if db.execute("""UPDATE actions SET state='cancelled',updated=?,sample=NULL
                                  WHERE id=? AND state='scheduled'""", (time(), row["id"])).rowcount:
                        return {"cancelled":True}
                if row and action == "restore" and row["state"] == "trashed":
                    return self.restore(row)
                raise ValueError("This entry is no longer available. Refresh the history.")
        if action == "open-trash":
            subprocess.run(["/usr/bin/open", str(Path.home() / ".Trash")], check=True, timeout=10)
            return {"ok":True}
        if action in ("tools", "stop-tool", "apps", "review-app", "uninstall", "reveal-leftover", "login-settings", "login-list",
                      "login-add", "login-remove", "running", "quit"):
            return app_action(self, data)
        raise ValueError("Unknown cleanup action.")
