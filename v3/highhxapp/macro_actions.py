"""Owner macro actions. Never overwrite a destination or run a trigger-supplied script."""
import os
from pathlib import Path
import shutil
from threading import Lock
import tempfile

from .code_runner import RUN_ENV_KEEP, RUN_PATH, RUN_LANGS, _run_cmd
from .development_jobs import DevelopmentJob


class MacroActions:
    def __init__(self, validate):
        self.validate = validate
        self.lock = Lock()
        self.jobs = {}

    def path(self, name):
        path = Path(name).expanduser()
        if not path.is_absolute() or ".." in path.parts or self.validate(path) != path:
            raise ValueError("Use an absolute, non-linked path in your workspace or home folder.")
        return path

    def watch(self, names):
        if not isinstance(names, list) or len(names)>100:
            raise ValueError("Choose up to 100 file triggers.")
        result = {}
        for name in names:
            try:
                info = self.path(name).lstat()
                result[name] = f"{info.st_dev}:{info.st_ino}:{info.st_size}:{info.st_mtime_ns}"
            except FileNotFoundError:
                result[name] = "absent"
            except (OSError, ValueError):
                result[name] = "unavailable"
        return result

    def script(self, data):
        language = data["language"]
        code = data["code"]
        if language not in ("python","javascript","bash") or not isinstance(code,str) or len(code)>200000:
            raise ValueError("Choose a supported runtime and script under 200,000 characters.")
        command = _run_cmd(language)
        if not command:
            raise ValueError(f"Install {language} before running this step.")
        directory = tempfile.TemporaryDirectory(prefix="highhx-macro-")
        try:
            root = Path(directory.name)
            source = root / ("step." + RUN_LANGS[language][1])
            source.write_text(code, encoding="utf-8")
            args = root / "argument"
            args.write_text(data.get("argument",""), encoding="utf-8")
            env = {name:os.environ[name] for name in RUN_ENV_KEEP if name in os.environ}
            env["PATH"] = RUN_PATH
            with self.lock:
                if len(self.jobs)>=4:
                    raise ValueError("Wait for another macro script to finish.")
                with args.open("rb") as stdin:
                    job = DevelopmentJob(root, "Macro", [part.replace("{f}",str(source)) for part in command],
                                         env, timeout=15, stdin=stdin)
                self.jobs[job.key] = job, directory
                return {"id":job.key}
        except Exception:
            directory.cleanup()
            raise

    def action(self, data):
        action=data["action"]
        if action=="watch":
            return self.watch(data["paths"])
        if action in ("status","stop"):
            key=data["id"]
            with self.lock:
                if key not in self.jobs:
                    raise ValueError("Macro script is no longer running.")
                job,directory=self.jobs[key]
                if action=="stop":
                    job.stop()
                result=job.info(0)
                if result["exit"] is not None or action=="stop":
                    self.jobs.pop(key)
                    directory.cleanup()
                return result
        if data.get("confirm") is not True:
            raise ValueError("Review and authorize this macro first.")
        if action=="script":
            return self.script(data)
        if action=="copy":
            src=self.path(data["source"])
            dst=self.path(data["destination"])
            if not src.is_file() or src.stat().st_size>256*1024**2:
                raise ValueError("Select a regular file up to 256 MiB.")
            fd=os.open(src,os.O_RDONLY|os.O_NOFOLLOW|os.O_NONBLOCK)
            with os.fdopen(fd,"rb") as source:
                with os.fdopen(os.open(dst,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),"wb") as target:
                    shutil.copyfileobj(source,target)
            return {"copied":str(dst)}
        raise ValueError("Unknown macro operation.")

    def close(self):
        with self.lock:
            for job,directory in self.jobs.values():
                job.stop()
                directory.cleanup()
            self.jobs.clear()
