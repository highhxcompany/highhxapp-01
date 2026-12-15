"""Conflict-preserving filesystem synchronization for portable vault documents."""

from hashlib import sha256
import json
import os
from pathlib import Path
from tempfile import NamedTemporaryFile, TemporaryDirectory
import sys
from urllib.parse import urlsplit
from threading import RLock
from time import time
from typing import Protocol
from uuid import uuid4

from .storage import write_atomic
from .credentials import platform_credentials
from .sync_git import GitSync
from .sync_transport import SnapshotEndpoint, generate_key


KINDS = {"notes", "attachments", "canvases"}


class SyncProvider(Protocol):
    def scan(self, kinds: set[str]) -> dict[str,str]: ...
    def fingerprint(self, relative: str) -> str | None: ...
    def copy_from(self, source: "FileSyncProvider", relative: str, digest: str,
                  destination: str, expected: str | None, *, source_recovery: bool = False): ...
    def recover(self, relative: str, expected: str) -> str: ...


def sync_kind(relative: str) -> str | None:
    path = Path(relative)
    if path.parts and path.parts[0] == "_assets":
        return "attachments"
    if path.suffix.lower() == ".md":
        return "notes"
    if path.suffix.lower() == ".canvas":
        return "canvases"
    return None


class FileSyncProvider:
    def __init__(self, root: Path) -> None:
        self.root = root.resolve()

    def path(self, relative: str, *, recovery=False) -> Path:
        if not isinstance(relative, str) or not relative or "\\" in relative or len(relative) > 2048:
            raise ValueError("Invalid synchronization path.")
        value = Path(relative)
        if value.is_absolute() or any(part in (".","..") or part.startswith(".") for part in value.parts):
            if not (recovery and value.parts[0] == ".highhx-sync-recovery"
                    and not any(part.startswith(".") for part in value.parts[1:])):
                raise ValueError("Invalid synchronization path.")
        path = self.root / value
        if path.resolve() != path:
            raise ValueError("Synchronization does not follow symbolic links.")
        return path

    @staticmethod
    def _digest(path: Path) -> str:
        result = sha256()
        with path.open("rb") as stream:
            for chunk in iter(lambda: stream.read(1024*1024), b""):
                result.update(chunk)
        return result.hexdigest()

    def fingerprint(self, relative: str) -> str | None:
        path = self.path(relative)
        if not path.exists():
            return None
        if not path.is_file():
            raise ValueError("A synchronization destination is occupied by a folder.")
        return self._digest(path)

    def scan(self, kinds: set[str]) -> dict[str,str]:
        output = {}
        pending = [self.root]
        while pending:
            directory = pending.pop()
            for path in directory.iterdir():
                if path.is_symlink() or path.name.startswith("."):
                    continue
                if path.is_dir():
                    if path.name == "_assets" and "attachments" in kinds or not path.name.startswith("_"):
                        pending.append(path)
                    continue
                relative = path.relative_to(self.root).as_posix()
                if path.is_file() and sync_kind(relative) in kinds:
                    try:
                        output[relative] = self._digest(path)
                    except FileNotFoundError:
                        continue
        return output

    def copy_from(self, source: "FileSyncProvider", relative: str, digest: str, destination: str,
                  expected: str | None, *, source_recovery: bool = False):
        original, target = source.path(relative,recovery=source_recovery), self.path(destination)
        target.parent.mkdir(parents=True, exist_ok=True)
        result = sha256()
        temp = None
        try:
            with NamedTemporaryFile(dir=target.parent, prefix=".highhx-sync-", delete=False) as staged:
                temp = Path(staged.name)
                with original.open("rb") as stream:
                    for chunk in iter(lambda: stream.read(1024*1024), b""):
                        staged.write(chunk); result.update(chunk)
                staged.flush()
                os.fsync(staged.fileno())
            if result.hexdigest() != digest or source._digest(original) != digest:
                raise ValueError("The source file changed during synchronization.")
            if self.fingerprint(destination) != expected:
                raise ValueError("The receiving file changed during synchronization.")
            if expected is None:
                os.link(temp,target)
            else:
                os.chmod(temp,target.stat().st_mode & 0o777)
                os.replace(temp,target)
        finally:
            if temp is not None:
                temp.unlink(missing_ok=True)

    def recover(self, relative: str, expected: str) -> str:
        original = self.path(relative)
        recovery = ".highhx-sync-recovery/" + uuid4().hex + "/" + relative
        destination = self.path(recovery,recovery=True)
        destination.parent.mkdir(parents=True,exist_ok=True)
        if self.fingerprint(relative) != expected:
            raise ValueError("The file changed before it could be recovered.")
        os.rename(original,destination)
        return recovery


class LocalSync:
    _lock = RLock()

    def __init__(self, root: Path) -> None:
        self.root = root.resolve()
        self.state = self.root / ".highhx-sync.json"
        self.local = FileSyncProvider(self.root)

    def _load(self):
        if self.state.is_symlink():
            raise ValueError("Synchronization settings must be a local file.")
        if not self.state.exists():
            return {"configuration":None,"peers":{},"device":uuid4().hex}
        with self.state.open(encoding="utf-8") as stream:
            return json.load(stream)

    def _save(self, state):
        write_atomic(self.state,json.dumps(state,ensure_ascii=False,separators=(",",":")))

    def _configure(self, state, data):
        mode = data.get("provider", "filesystem")
        if mode not in ("filesystem", "icloud", "git", "webdav", "peer"):
            raise ValueError("Select a sync provider.")
        kinds = data.get("kinds",[])
        if not isinstance(kinds,list) or not kinds or not all(isinstance(kind,str) and kind in KINDS for kind in kinds):
            raise ValueError("Select at least one document type.")
        state.setdefault("device",uuid4().hex)
        config = {"provider": mode, "kinds": sorted(set(kinds)), "auto": data.get("auto") is True,
                  "deletions": data.get("deletions") is True}
        if mode in ("webdav","peer"):
            url = data.get("url", "").strip()
            parsed = urlsplit(url)
            if parsed.scheme!="https" or not parsed.hostname or parsed.username is not None or parsed.password is not None or parsed.query or parsed.fragment:
                raise ValueError("Use a valid HTTPS URL for the encrypted snapshot.")
            config.update(url=url,user=data.get("user","").strip(),folder="")
            previous = state.get("configuration") or {}
            key_name = self._credential_name(config)
            key, secret = data.get("key","").strip(), data.get("secret","")
            stored = previous.get("url")==url and previous.get("user")==config["user"] and previous.get("stored")
            if key or secret:
                if not key or not secret:
                    raise ValueError("To store credentials, provide both values and unlock the system credential store.")
                SnapshotEndpoint(config,secret,key)
                platform_credentials().set(key_name, json.dumps({"key":key,"secret":secret}))
                stored=True
            config["stored"]=bool(stored)
            if config["auto"] and not stored and not os.environ.get("HIGHHX_SYNC_KEY"):
                raise ValueError("Automatic remote sync requires saved credentials or configured environment variables.")
        else:
            value = data.get("folder")
            if not isinstance(value,str) or not value.strip():
                raise ValueError("Enter the full path to an existing destination folder.")
            raw = Path(value.strip()).expanduser()
            if not raw.is_absolute() or raw.is_symlink() or not raw.is_dir():
                raise ValueError("Choose an existing local destination folder.")
            folder = raw.resolve()
            if folder == self.root or folder in self.root.parents or self.root in folder.parents:
                raise ValueError("Synchronization requires two separate folders.")
            if mode=="icloud":
                cloud=Path.home()/"Library/Mobile Documents/com~apple~CloudDocs"
                if sys.platform!="darwin" or not folder.is_relative_to(cloud.resolve()):
                    raise ValueError("Choose an existing subfolder of iCloud Drive on this Mac.")
            if mode=="git" and config["auto"]:
                raise ValueError("Git synchronization requires a manual review before publishing.")
            config["folder"]=str(folder)
        state["configuration"]=config
        return self._peer(state)

    @staticmethod
    def _peer(state):
        configuration = state["configuration"]
        if configuration is None:
            raise ValueError("Configure a destination folder first.")
        address = configuration.get("url")
        key = address + "\0" + configuration.get("user", "") if address else configuration["folder"]
        return state["peers"].setdefault(key, {"baseline":{},"conflicts":{},"history":[],"last":0})

    @staticmethod
    def _report(state):
        configuration = state["configuration"]
        if configuration is None:
            return {"configuration":None,"history":[],"conflicts":[]}
        peer = LocalSync._peer(state)
        return {"configuration":configuration,"history":peer["history"],"device":state.get("device"),
                "conflicts":list(peer["conflicts"].values())}

    def _conflict(self, peer, remote, relative, left, right):
        prior = peer["conflicts"].get(relative)
        if prior and (prior["local"],prior["remote"]) == (left,right):
            return False
        copy = None
        if right is not None:
            path = Path(relative)
            name = path.stem + " (sync conflict " + right[:10] + ")" + path.suffix
            copy = path.with_name(name).as_posix()
            existing = self.local.fingerprint(copy)
            if existing not in (None,right):
                copy = path.with_name(path.stem + " (sync conflict " + uuid4().hex[:12] + ")" + path.suffix).as_posix()
                existing = None
            if existing is None:
                self.local.copy_from(remote,relative,right,copy,None)
        peer["conflicts"][relative] = {"path":relative,"local":left,"remote":right,"copy":copy}
        return True

    def _run(self, state, provider=None, *, persist=True, checkpoint=None):
        peer = self._peer(state)
        config = state["configuration"]
        provider = provider or FileSyncProvider(Path(config["folder"]))
        kinds = set(config["kinds"])
        local, remote = self.local.scan(kinds), provider.scan(kinds)
        baseline = peer["baseline"]
        result = {"at":int(time()),"uploaded":0,"downloaded":0,"deletions":0,"conflicts":0,
                  "errors":[],"versions":[],"device":state.get("device")}
        def record_version(path,digest):
            if len(result["versions"]) < 200:
                result["versions"].append({"path":path,"digest":digest})
        for path in sorted(set(local) | set(remote) | set(baseline)):
            if checkpoint:checkpoint()
            if sync_kind(path) not in kinds or " (sync conflict " in path:
                continue
            left, right, old = local.get(path),remote.get(path),baseline.get(path)
            try:
                if left == right:
                    if left is None:
                        baseline.pop(path,None)
                    else:
                        baseline[path] = left
                    peer["conflicts"].pop(path,None)
                    if left != old:
                        record_version(path,left)
                    continue
                if path in peer["conflicts"] or (left != old and right != old):
                    result["conflicts"] += self._conflict(peer,provider,path,left,right)
                    continue
                destination, source, current, incoming, direction = (
                    (provider,self.local,right,left,"uploaded") if right == old else
                    (self.local,provider,left,right,"downloaded")
                )
                if incoming is None:
                    if not config["deletions"]:
                        source.copy_from(destination,path,current,path,None)
                        result["downloaded" if direction == "uploaded" else "uploaded"] += 1
                        baseline[path] = current
                    else:
                        recovery = destination.recover(path,current)
                        result.setdefault("recovered", []).append({"path":path,"copy":recovery,"side":direction})
                        baseline.pop(path,None)
                        result["deletions"] += 1
                        record_version(path,None)
                else:
                    destination.copy_from(source,path,incoming,path,current)
                    baseline[path] = incoming
                    result[direction] += 1
                    record_version(path,incoming)
            except (OSError,ValueError) as error:
                if len(result["errors"]) < 30:
                    result["errors"].append({"path":path,"message":str(error)})
        peer["last"] = result["at"]
        peer["history"] = [result,*peer["history"][:19]]
        if persist:self._save(state)
        return self._report(state)

    def _resolve(self, state, relative, choice, provider=None, *, persist=True):
        peer = self._peer(state)
        if not isinstance(relative,str):
            raise ValueError("Choose a recorded conflict.")
        record = peer["conflicts"].get(relative)
        if record is None or choice not in ("local","remote"):
            raise ValueError("Choose a recorded conflict and the version to keep.")
        provider = provider or FileSyncProvider(Path(state["configuration"]["folder"]))
        left, right = self.local.fingerprint(relative),provider.fingerprint(relative)
        if (left,right) != (record["local"],record["remote"]):
            raise ValueError("The files changed again. Run synchronization to refresh the conflict.")
        source,destination,winner,loser = ((self.local,provider,left,right) if choice == "local"
                                           else (provider,self.local,right,left))
        recovery = None
        if loser is not None:
            recovery = destination.recover(relative,loser)
        try:
            if winner is not None:
                destination.copy_from(source,relative,winner,relative,None)
        except Exception:
            if recovery and not destination.path(relative).exists():
                os.link(destination.path(recovery,recovery=True),destination.path(relative))
            raise
        if winner is None:
            peer["baseline"].pop(relative,None)
        else:
            peer["baseline"][relative] = winner
        peer["conflicts"].pop(relative,None)
        peer["history"] = [{"at":int(time()),"resolved":relative,"choice":choice,"recovery":recovery,"versions":[{"path":relative,"digest":winner}]},*peer["history"][:19]]
        if persist:self._save(state)
        return self._report(state)

    def _restore_copy(self, state, relative, recovery, side, provider=None):
        peer = self._peer(state)
        allowed = {
            (item["path"], item["copy"], "remote" if item["side"] == "uploaded" else "local")
            for event in peer["history"] for item in event.get("recovered", [])
        }
        allowed.update(
            (event["resolved"], event["recovery"], "remote" if event["choice"] == "local" else "local")
            for event in peer["history"] if event.get("recovery")
        )
        if (relative,recovery,side) not in allowed:
            raise ValueError("Choose a recovery copy from the synchronization history.")
        provider = self.local if side == "local" else (provider or FileSyncProvider(Path(state["configuration"]["folder"])))
        original = provider.path(recovery,recovery=True)
        if not original.is_file():
            raise ValueError("This recovery copy is unavailable.")
        path = Path(relative)
        target = path.with_name(path.stem + " (restored " + uuid4().hex[:8] + ")" + path.suffix).as_posix()
        self.local.copy_from(provider,recovery,provider._digest(original),target,None,source_recovery=True)
        return {"restored":target}

    def _credential_name(self, config):
        return "sync:" + sha256((str(self.root)+"\0"+config["url"]+"\0"+config.get("user","")).encode()).hexdigest()

    def _remote(self, state, data, action, checkpoint=None):
        config=state["configuration"]
        if not config:raise ValueError("Configure a sync destination first.")
        if config.get("provider")=="git":
            git=GitSync(Path(config["folder"]))
            if action=="run":git.prepare()
            if action=="publish":
                if data.get("confirmed") is not True:raise ValueError("Review and confirm the Git publication.")
                previous=self._peer(state)["history"]
                if not previous:raise ValueError("Run synchronization before publishing.")
                last=previous[0]
                known={item["path"] for item in last.get("versions",[])}
                known.update(item["path"] for item in last.get("recovered",[]))
                if last.get("resolved"):known.add(last["resolved"])
                return git.publish(known,lambda name:sync_kind(name) in config["kinds"])
        if config.get("provider") not in ("webdav","peer"):
            if action=="run":return self._run(state,checkpoint=checkpoint)
            if action=="resolve":return self._resolve(state,data.get("path"),data.get("choice"))
            if action=="restore":return self._restore_copy(state,data.get("path"),data.get("copy"),data.get("side"))
            raise ValueError("Choose Git synchronization before publishing.")
        key, secret = data.get("key") or os.environ.get("HIGHHX_SYNC_KEY",""), data.get("secret") or os.environ.get("HIGHHX_SYNC_SECRET","")
        if (not key or not secret) and config.get("stored"):
            stored=platform_credentials().get(self._credential_name(config))
            if stored:
                credentials=json.loads(stored)
                key=key or credentials.get("key","");secret=secret or credentials.get("secret","")
        endpoint=SnapshotEndpoint(config,secret,key)
        with TemporaryDirectory(prefix="highhx-sync-snapshot-") as folder:
            stage=Path(folder).resolve()
            etag=endpoint.download(stage)
            provider=FileSyncProvider(stage)
            if action=="restore":
                return self._restore_copy(state,data.get("path"),data.get("copy"),data.get("side"),provider)
            if checkpoint:checkpoint()
            before=provider.scan(set(config["kinds"]))
            if action=="run":result=self._run(state,provider,persist=False,checkpoint=checkpoint)
            elif action=="resolve":result=self._resolve(state,data.get("path"),data.get("choice"),provider,persist=False)
            else:raise ValueError("Unknown remote sync action.")
            if checkpoint:checkpoint()
            if provider.scan(set(config["kinds"]))!=before:
                endpoint.upload(stage,etag)
            self._save(state)
            return result

    def action(self,data):
        with self._lock:
            state = self._load()
            action = data.get("action")
            if action == "status":
                return self._report(state)
            if action == "configure":
                self._configure(state,data)
                self._save(state)
                return self._report(state)
            if action in ("run","resolve","restore","publish"):
                return self._remote(state,data,action)
            if action == "generate_key":
                return {"key":generate_key()}
            if action == "disconnect":
                state["configuration"] = None
                self._save(state)
                return self._report(state)
            raise ValueError("Unknown synchronization action.")

    def background(self, checkpoint):
        with self._lock:
            return self._remote(self._load(), {}, "run", checkpoint)

    def tick(self, *, changed=False):
        if not self.state.is_file() or not self._lock.acquire(blocking=False):
            return
        try:
            state = self._load()
            config = state["configuration"]
            if config and config["auto"] and time()-self._peer(state)["last"] >= (8 if changed else 120):
                self._remote(state, {}, "run")
        finally:
            self._lock.release()
