"""Registered development commands and securely stored environment profiles."""

from hashlib import sha256
from http.client import HTTPConnection, HTTPSConnection, HTTPException
import json
import os
from threading import Thread
from tempfile import NamedTemporaryFile
from urllib.parse import urlsplit
import re

from .credentials import platform_credentials
from .local_database import LocalDatabase
from .lsp_language import locate
from .port_inventory import PortInventory


SCHEMA = ((
    "CREATE TABLE profiles(root TEXT NOT NULL, name TEXT NOT NULL, env TEXT NOT NULL, secret_names TEXT NOT NULL, PRIMARY KEY(root,name))",
    "CREATE TABLE launchers(root TEXT NOT NULL, name TEXT NOT NULL, steps TEXT NOT NULL, PRIMARY KEY(root,name))",
    "CREATE TABLE deployments(id INTEGER PRIMARY KEY,root TEXT NOT NULL,label TEXT NOT NULL,job TEXT NOT NULL,created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
), (
    "ALTER TABLE deployments ADD COLUMN result TEXT NOT NULL DEFAULT ''",
))
VARIABLE = re.compile(r"[A-Za-z_][A-Za-z0-9_]{0,100}")


class ProjectLaunchpad:
    def __init__(self, vault, development):
        self.db = LocalDatabase(vault / ".highhx-launchpad.sqlite3", SCHEMA)
        self.development = development

    def secret_key(self, root, profile, name):
        return "environment:" + sha256(f"{self.db.path}:{root}:{profile}:{name}".encode()).hexdigest()

    @staticmethod
    def name(data):
        name = data.get("name", "")
        if not isinstance(name, str) or not name.strip() or len(name) > 100:
            raise ValueError("Enter a name up to 100 characters.")
        return name.strip()

    @staticmethod
    def validate_environment(fields):
        if not isinstance(fields, dict) or len(fields) > 100 or any(
                not VARIABLE.fullmatch(key) or not isinstance(value, str) or "\0" in value or len(value) > 8000
                for key, value in fields.items()):
            raise ValueError("Provide environment values as a JSON object of valid names and strings.")
        return fields

    def profile(self, db, root, name):
        if not name:
            return {}
        row = db.execute("SELECT env,secret_names FROM profiles WHERE root=? AND name=?", (str(root), name)).fetchone()
        if not row:
            raise ValueError("Environment profile was removed.")
        values = json.loads(row["env"])
        for field in json.loads(row["secret_names"]):
            value = platform_credentials().get(self.secret_key(root, name, field))
            if value is None:
                raise ValueError(f"Unlock the system credential store to read {field}.")
            values[field] = value
        return values

    @staticmethod
    def dotenv(root, name):
        if not re.fullmatch(r"\.env(?:\.[A-Za-z0-9_.-]{1,50})?", name):
            raise ValueError("Choose a .env filename in the project root.")
        path = root / name
        if path.is_symlink() or path.exists() and not path.is_file():
            raise ValueError("The environment file must be a regular local file.")
        return path

    @staticmethod
    def health_address(value):
        parsed = urlsplit(value)
        if (parsed.scheme not in {"https", "http"} or not parsed.hostname
                or parsed.username is not None or parsed.password is not None or parsed.fragment):
            raise ValueError("Enter an HTTP or HTTPS health URL without credentials or fragments.")
        return parsed

    def app_status(self, value):
        parsed = self.health_address(value)
        connection_type = HTTPSConnection if parsed.scheme == "https" else HTTPConnection
        client = connection_type(parsed.hostname, parsed.port, timeout=5)
        try:
            path = parsed.path or "/"
            if parsed.query:
                path += "?" + parsed.query
            client.request("HEAD", path)
            with client.getresponse() as response:
                return {"status": response.status, "healthy": 200 <= response.status < 300}
        except (OSError, HTTPException) as error:
            raise ValueError(f"Application health check failed: {error}") from error
        finally:
            client.close()

    def watch_deployment(self, process, identifier):
        status = process.wait()
        with self.db.transaction() as db:
            db.execute("UPDATE deployments SET result=? WHERE id=?", (f"Exit {status}", identifier))

    def action(self, root, env, data, terminal=None):
        action = data.get("action")
        if action in {"ports_system", "identify_port", "stop_port"}:
            if os.name != "posix":
                raise ValueError("System port inspection requires POSIX lsof and ps.")
            inventory = PortInventory(env)
            if action == "ports_system":
                return inventory.list()
            if action == "identify_port":
                return {"identity":inventory.identity(data["pid"])}
            if data.get("confirmed") is not True:
                raise ValueError("Confirm the selected process before stopping it.")
            return inventory.stop(data["pid"], data["address"], data["identity"])
        if action == "health":
            settings = self.development.settings(root)
            checks = {
                "npm audit": ["npm", "audit", "--json"],
                "npm outdated": ["npm", "outdated", "--json"],
                "Python audit": ["pip-audit", "--format", "json"],
                "Python outdated": [settings["interpreter"], "-m", "pip", "list", "--outdated", "--format=json"],
                **({"Build": settings["commands"]["build"]} if "build" in settings["commands"] else {}),
            }
            command = checks.get(data.get("check"))
            if not command or not (tool := locate(command, env)):
                raise ValueError("Configure a build command or install the selected check tool.")
            return self.development.jobs.add(root, data["check"], [tool, *command[1:]], env, 120)
        if action in ("ports", "jobs", "poll", "stop", "dependencies"):
            return self.development.action(root, env, data)
        if action == "read_env":
            path = self.dotenv(root, data["name"])
            try:
                with path.open(encoding="utf-8") as stream:
                    text = stream.read(64001)
            except FileNotFoundError:
                text = ""
            if len(text) > 64000:
                raise ValueError("Environment file exceeds 64,000 characters.")
            return {"text": text}
        if action == "write_env":
            path = self.dotenv(root, data["name"])
            text = data["text"]
            if not isinstance(text, str) or len(text) > 64000 or "\0" in text:
                raise ValueError("Invalid environment file content.")
            temporary = None
            try:
                with NamedTemporaryFile(dir=root, prefix=".highhx-env-", delete=False, mode="w", encoding="utf-8") as stream:
                    temporary = root / os.path.basename(stream.name)
                    stream.write(text)
                    stream.flush()
                    os.fsync(stream.fileno())
                temporary.chmod(0o600)
                os.replace(temporary, path)
            finally:
                if temporary:
                    temporary.unlink(missing_ok=True)
            return {"ok": True}
        with self.db.transaction() as db:
            if action == "list":
                return {"profiles": [{**dict(row), "env": json.loads(row["env"]), "secret_names": json.loads(row["secret_names"])}
                                     for row in db.execute("SELECT name,env,secret_names FROM profiles WHERE root=? ORDER BY name", (str(root),))],
                        "launchers": [{**dict(row), "steps": json.loads(row["steps"])}
                                      for row in db.execute("SELECT name,steps FROM launchers WHERE root=? ORDER BY name", (str(root),))],
                        "deployments": [dict(row) for row in db.execute(
                            "SELECT id,label,job,created,result FROM deployments WHERE root=? ORDER BY id DESC LIMIT 100", (str(root),))]}
            name = self.name(data)
            if action == "profile":
                values = self.validate_environment(data.get("values", {}))
                secrets = self.validate_environment(data.get("secrets", {}))
                old = db.execute("SELECT secret_names FROM profiles WHERE root=? AND name=?", (str(root), name)).fetchone()
                retained = (set(json.loads(old[0])) if old else set()) - set(values)
                retained.update(secrets)
                for key, value in secrets.items():
                    platform_credentials().set(self.secret_key(root, name, key), value)
                db.execute("INSERT INTO profiles VALUES (?,?,?,?) ON CONFLICT(root,name) DO UPDATE SET env=excluded.env,secret_names=excluded.secret_names",
                           (str(root), name, json.dumps({k: v for k, v in values.items() if k not in secrets}), json.dumps(sorted(retained))))
                return {"ok": True}
            if action == "launcher":
                steps = data.get("steps")
                if not isinstance(steps, list) or not 1 <= len(steps) <= 10:
                    raise ValueError("Configure 1–10 startup commands.")
                for step in steps:
                    self.development.command(step["argv"])
                    self.name({"name": step["label"]})
                    if step.get("health_url"):
                        self.health_address(step["health_url"])
                    if step.get("role", "service") not in ("service", "deployment", "terminal", "database"):
                        raise ValueError("Choose a supported startup command role.")
                db.execute("INSERT INTO launchers VALUES (?,?,?) ON CONFLICT(root,name) DO UPDATE SET steps=excluded.steps",
                           (str(root), name, json.dumps(steps)))
                return {"ok": True}
            if action == "deployment_status":
                record = db.execute("SELECT steps FROM launchers WHERE root=? AND name=?", (str(root), name)).fetchone()
                endpoint = next((step.get("health_url") for step in json.loads(record["steps"])
                                 if step.get("health_url")), None) if record else None
                if not endpoint:
                    raise ValueError("Set a health_url on a launcher step first.")
                return self.app_status(endpoint)
            if action == "launch":
                row = db.execute("SELECT steps FROM launchers WHERE root=? AND name=?", (str(root), name)).fetchone()
                if not row:
                    raise ValueError("Choose a saved launcher.")
                inherited = {key:value for key,value in env.items() if not key.startswith(("HIGHHX_", "JOT_"))}
                environment = {**inherited, **self.development.settings(root)["environment"], **self.profile(db, root, data.get("profile"))}
                environment.pop("JOT_TOKEN", None)
                configured = []
                for step in json.loads(row["steps"]):
                    command = step["argv"]
                    executable = locate(command, environment)
                    if not executable:
                        raise ValueError("Executable not found: " + command[0])
                    configured.append((step, [executable, *command[1:]]))
                jobs, terminals = [], []
                for step, command in configured:
                    if step.get("role") == "terminal":
                        if terminal is None:
                            raise ValueError("An integrated terminal is unavailable.")
                        terminals.append(terminal(command, environment))
                        continue
                    job = self.development.jobs.add(root, step["label"], command, environment)
                    jobs.append(job)
                    if step.get("role") == "deployment":
                        row = db.execute("INSERT INTO deployments(root,label,job) VALUES (?,?,?)",
                                         (str(root), step["label"], job["id"]))
                        process = self.development.jobs.get(root, job["id"]).process
                        Thread(target=self.watch_deployment, args=(process, row.lastrowid),
                               daemon=True, name="deployment-result").start()
                return {"jobs": jobs, "terminals": terminals}
        raise ValueError("Unknown launchpad operation.")
