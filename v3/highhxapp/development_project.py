"""IDE project settings, manifests, and local development tasks."""

import ast
from hashlib import sha256
import json
import os
from pathlib import Path
import re
import subprocess
import sys

from highhxapp.development_jobs import DevelopmentJobs
from highhxapp.local_database import LocalDatabase
from highhxapp.lsp_language import locate

SCHEMA = (("CREATE TABLE projects (root TEXT PRIMARY KEY, settings TEXT NOT NULL)",),)
SKIP = {".git", ".venv", "venv", "node_modules", "__pycache__", "site-packages", "dist", "build"}
EDITABLE = {".html", ".htm", ".css", ".js", ".mjs", ".json", ".ts", ".tsx", ".jsx", ".svg", ".vue", ".svelte", ".py"}


class DevelopmentProject:
    def __init__(self, root):
        self.db = LocalDatabase(root / ".highhx-development.sqlite3", SCHEMA)
        self.jobs = DevelopmentJobs()

    @staticmethod
    def path(root, supplied, kind=None):
        p = Path(supplied)
        if not p.is_absolute():
            p = root / p
        path = p.resolve()
        if not path.is_relative_to(root):
            raise ValueError("Choose a path inside the project.")
        if kind == "file" and not path.is_file() or kind == "directory" and not path.is_dir():
            raise ValueError("The selected project path does not exist.")
        return path

    @staticmethod
    def command(command):
        if not isinstance(command, list) or not 1 <= len(command) <= 100 or any(
                not isinstance(arg, str) or len(arg) > 4000 or "\0" in arg for arg in command) or not command[0]:
            raise ValueError("Enter a command as a JSON array of an executable and arguments.")
        return command

    def settings(self, root):
        with self.db.transaction() as connection:
            row = connection.execute("SELECT settings FROM projects WHERE root=?", (str(root),)).fetchone()
            return json.loads(row["settings"]) if row else {"interpreter": sys.executable, "environment": {}, "commands": {}}

    def save(self, root, form, env):
        interpreter = form.get("interpreter") or sys.executable
        interpreter = str(Path(interpreter).expanduser()) if not interpreter.startswith(".") else str(root / interpreter)
        if not locate([interpreter], env):
            raise ValueError("Python interpreter is unavailable.")
        environment = form.get("environment", {})
        if not isinstance(environment, dict) or len(environment) > 100 or any(
                not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]{0,80}", key) or not isinstance(value, str)
                or len(value) > 8000 or "\0" in value for key,value in environment.items()):
            raise ValueError("Invalid project environment variable.")
        commands = form.get("commands", {})
        if not isinstance(commands, dict) or len(commands) > 40 or any(not name.strip() or len(name)>100 for name in commands):
            raise ValueError("Invalid project commands.")
        settings = {"interpreter": interpreter, "environment": environment,
                    "commands": {name: self.command(value) for name,value in commands.items()}}
        with self.db.transaction() as db:
            db.execute("INSERT INTO projects VALUES (?,?) ON CONFLICT(root) DO UPDATE SET settings=excluded.settings",
                       (str(root), json.dumps(settings)))
        return settings

    def interpreters(self, root, env):
        candidates = [sys.executable, locate(["python3"], env)]
        for folder in (".venv", "venv", "env"):
            path = root / folder / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
            if path.is_file():
                candidates.append(str(path))
        return list(dict.fromkeys(value for value in candidates if value))

    @staticmethod
    def files(root, limit=2000):
        for directory, folders, files in os.walk(root, followlinks=False):
            folders[:] = sorted(name for name in folders if not name.startswith(".") and name not in SKIP)
            for name in sorted(files):
                path = Path(directory) / name
                if name.startswith(".") or path.is_symlink():
                    continue
                yield path
                limit -= 1
                if not limit:
                    return

    def fingerprint(self, root):
        summary = sha256()
        for path in self.files(root):
            try:
                if path.suffix.lower() in EDITABLE:
                    stamp = path.stat()
                    summary.update(f"{path.relative_to(root)}:{stamp.st_mtime_ns}:{stamp.st_size}\n".encode())
            except FileNotFoundError:
                continue
        return {"revision": summary.hexdigest()}

    def dependencies(self, root):
        output = []
        package = root / "package.json"
        if package.is_file() and package.stat().st_size <= 1024 * 1024:
            doc = json.loads(package.read_text())
            for section in ("dependencies", "devDependencies", "peerDependencies", "optionalDependencies"):
                output.extend({"source": "package.json", "target": name, "version": str(version), "type": section}
                              for name, version in doc.get(section, {}).items())
        pyproject = root / "pyproject.toml"
        if pyproject.is_file() and pyproject.stat().st_size <= 1024 * 1024:
            try:
                import tomllib
            except ImportError:
                raise ValueError("Use Python 3.11 or later to read TOML project dependencies.") from None
            doc = tomllib.loads(pyproject.read_text())
            project = doc.get("project", {})
            for section, items in {"dependencies": project.get("dependencies", []), **project.get("optional-dependencies", {})}.items():
                output.extend({"source":"pyproject.toml","target":value,"version":"","type":section} for value in items)
        for filename in ("requirements.txt", "requirements-dev.txt"):
            version_file = root / filename
            if version_file.is_file() and version_file.stat().st_size <= 1024 * 1024:
                output.extend({"source": filename, "target": line.strip(), "version": "", "type": "requirements"}
                              for line in version_file.read_text().splitlines() if line.strip() and not line.lstrip().startswith("#"))
        local = {}
        for path in self.files(root):
            if path.suffix == ".py" and path.stat().st_size <= 256 * 1024:
                parts = list(path.relative_to(root).with_suffix("").parts)
                if parts[-1] == "__init__":
                    parts.pop()
                local[".".join(parts)] = path
                if len(local) >= 300:
                    break
        for name, path in local.items():
            try:
                tree = ast.parse(path.read_bytes())
            except (OSError, SyntaxError):
                continue
            refs = set()
            for node in ast.walk(tree):
                if isinstance(node, ast.Import):
                    refs.update(alias.name for alias in node.names)
                elif isinstance(node, ast.ImportFrom):
                    package = name.split(".") if path.name=="__init__.py" else name.split(".")[:-1]
                    base = ".".join(package[:len(package)-node.level+1]) if node.level else ""
                    module = ".".join(filter(None, [base,node.module]))
                    if module:
                        refs.add(module)
                        refs.update(module+"."+alias.name for alias in node.names if alias.name!="*")
            output.extend({"source":path.relative_to(root).as_posix(),"target":local[ref].relative_to(root).as_posix(),
                           "version":"","type":"Python import"} for ref in sorted(refs & local.keys()) if local[ref]!=path)
            if len(output)>=1500:
                break
        return {"links":output[:1500]}

    def ports(self, root, env):
        rows = [job for job in self.jobs.list(root) if job["exit"] is None]
        executable = locate(["lsof"], env)
        if not executable:
            raise ValueError("Install lsof to inspect ports owned by development processes.")
        if not rows:
            return []
        # Include listeners created by child processes inside the managed process groups.
        ps = locate(["ps"], env)
        if not ps:
            raise ValueError("The local process lister is unavailable.")
        groups = {row["pid"]: row for row in rows}
        identities = {}
        mapping = subprocess.run([ps, "-axo", "pid=,pgid="], capture_output=True, text=True, timeout=5, env=env, check=True)
        for line in mapping.stdout.splitlines():
            values = line.split()
            if len(values) == 2 and all(item.isdecimal() for item in values):
                pid, group = map(int,values)
                if group in groups:
                    identities[pid]=groups[group]
        if not identities:
            return []
        result = subprocess.run([executable, "-nP", "-a", "-p", ",".join(map(str,identities)),
                                 "-iTCP", "-sTCP:LISTEN", "-Fpn"], capture_output=True, text=True, timeout=6, env=env)
        if result.returncode and result.stderr:
            raise ValueError(result.stderr.strip())
        output, pid = [], None
        for field in result.stdout.splitlines():
            if field.startswith("p") and field[1:].isdecimal():
                pid=int(field[1:])
            if field.startswith("n") and pid in identities:
                output.append({"address":field[1:],"pid":pid,"job":identities[pid]["id"],"name":identities[pid]["label"]})
        return output

    def start(self, root, env, data):
        action = data["action"]
        settings = self.settings(root)
        environment = {**env, **settings["environment"]}
        environment.pop("JOT_TOKEN", None)
        interpreter = settings["interpreter"]
        if action == "venv":
            path = self.path(root,data.get("path") or ".venv")
            if path.exists():
                raise ValueError("Choose a new virtual environment folder.")
            return self.jobs.add(root,"Create "+path.name,[interpreter,"-m","venv",str(path)],environment,240)
        if action in ("discover","run-one","run-all","coverage","cpu","memory"):
            tool = Path(__file__).with_name("python_development.py")
            config = {}
            if action in ("cpu","memory"):
                path = self.path(root,data["path"],"file")
                if path.suffix != ".py":
                    raise ValueError("The local profiler accepts Python scripts.")
                config={"path":str(path),"args":self.command(["script",*data.get("args",[])])[1:]}
            else:
                directory=self.path(root,data.get("directory") or ".","directory")
                runner=data.get("runner","unittest")
                if runner not in ("unittest","pytest"):
                    raise ValueError("Choose unittest or pytest.")
                config={"directory":str(directory),"runner":runner}
                if action=="run-one":
                    target=data["target"]
                    self.path(root,target["path"],"file")
                    config["target"]={"id":target["id"],"path":str(self.path(root,target["path"],"file"))}
            return self.jobs.add(root,action,[interpreter,"-u",str(tool),action,json.dumps(config)],environment,180)
        if action == "install":
            manager = data.get("manager")
            if manager == "npm":
                self.path(root,"package.json","file")
                command=["npm","ci" if (root/"package-lock.json").exists() else "install"]
            elif manager == "pip":
                target=self.path(root,data.get("path") or "requirements.txt","file")
                command=[interpreter,"-m","pip","install","-r",str(target)]
            else:
                raise ValueError("Choose npm or pip.")
        elif action == "dev":
            command=self.command(data["command"])
            label="Development server"
        elif action == "task":
            command=settings["commands"].get(data["name"])
            if not command:
                raise ValueError("This project command no longer exists.")
            label=data["name"]
        else:
            raise ValueError("Unknown development job.")
        tool=locate(command,environment)
        if not tool:
            raise ValueError(f"Executable not found: {command[0]}")
        return self.jobs.add(root,label if action!="install" else "Install dependencies",[tool,*command[1:]],environment,
                             360 if action=="install" else None)

    def action(self, root, env, data):
        if not root.is_dir():
            raise ValueError("Choose an existing code project folder.")
        action=data.get("action")
        if action=="load":
            return {"settings":self.settings(root),"interpreters":self.interpreters(root,env)}
        if action=="save":
            return self.save(root,data["settings"],env)
        if action=="jobs":
            return self.jobs.list(root)
        if action in ("stop","poll"):
            job=self.jobs.get(root,data["id"])
            if action=="stop":job.stop()
            return job.info(int(data.get("after",0)))
        if action=="ports":
            return self.ports(root,env)
        if action=="dependencies":
            return self.dependencies(root)
        if action=="fingerprint":
            return self.fingerprint(root)
        return self.start(root,env,data)
