"""Debounced native file-change notifications and periodic reconciliation."""

from contextlib import suppress
import os
from pathlib import Path
import select
from threading import Event, Thread
from time import monotonic


class VaultWatcher:
    def __init__(self, root, handler, on_error):
        self.root, self.handler, self.on_error = root, handler, on_error
        self.ended = Event()
        self.thread = Thread(target=self.run, name="vault-index-watcher", daemon=True)

    def start(self):
        self.thread.start()

    def close(self):
        self.ended.set()
        if self.thread.is_alive():
            self.thread.join(timeout=3)

    def notify(self, changed):
        try:
            self.handler(changed)
        except (OSError, ValueError) as error:
            self.on_error(error)

    def candidates(self):
        pending = [self.root]
        while pending:
            folder = pending.pop()
            yield folder
            with suppress(FileNotFoundError):
                for child in folder.iterdir():
                    if child.name.startswith(".") or child.is_symlink():
                        continue
                    if child.is_dir() and (not child.name.startswith("_") or child.name == "_assets"):
                        pending.append(child)
                    elif child.is_file() and (child.suffix.lower() in {".md",".canvas"} or folder.name=="_assets"):
                        yield child

    def register(self, queue, by_path):
        eligible = set()
        flags = select.KQ_NOTE_WRITE | select.KQ_NOTE_DELETE | select.KQ_NOTE_RENAME | select.KQ_NOTE_ATTRIB
        for index, path in enumerate(self.candidates()):
            if index>=350:break
            eligible.add(path)
            if path in by_path:continue
            try:
                fd=os.open(path,getattr(os,"O_EVTONLY",os.O_RDONLY)|getattr(os,"O_NOFOLLOW",0))
            except FileNotFoundError:
                continue
            try:
                event=select.kevent(fd,filter=select.KQ_FILTER_VNODE,flags=select.KQ_EV_ADD|select.KQ_EV_CLEAR,fflags=flags)
                queue.control([event],0,0)
            except Exception:
                os.close(fd)
                raise
            by_path[path]=fd
        for path in set(by_path)-eligible:
            os.close(by_path.pop(path))

    def native(self):
        paths={}
        due=None
        last=monotonic()
        with select.kqueue() as queue:
            try:
                self.register(queue,paths)
                while not self.ended.is_set():
                    entries=queue.control(None,64,.5)
                    now=monotonic()
                    if entries:
                        stale={entry.ident for entry in entries if entry.fflags&(select.KQ_NOTE_RENAME|select.KQ_NOTE_DELETE)}
                        for path, fd in list(paths.items()):
                            if fd in stale:os.close(paths.pop(path))
                        due=now+.7 if due is None else due
                    if (due is not None and due<=now) or now-last>=45:
                        changed=due is not None
                        self.register(queue,paths)
                        self.notify(changed)
                        last=now;due=None
            finally:
                for fd in paths.values():os.close(fd)

    def run(self):
        self.notify(False)
        if hasattr(select,"kqueue"):
            try:self.native()
            except OSError as error:self.on_error(error)
        while not self.ended.wait(30):
            self.notify(False)
