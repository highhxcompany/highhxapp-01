"""Saved SSH connections and a strict OpenSSH command adapter."""

import ipaddress
import json
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import tempfile
from uuid import uuid4

from highhxapp.local_database import LocalDatabase
from highhxapp.ssh_remote import REMOTE_HELPER

SCHEMA = (("CREATE TABLE profiles (id TEXT PRIMARY KEY, name TEXT NOT NULL, details TEXT NOT NULL)",),)


class SSHWorkspace:
    def __init__(self, root, environment):
        self.db = LocalDatabase(root / ".highhx-ssh.sqlite3", SCHEMA)
        self.env = environment
        self.tool = shutil.which("ssh", path=environment.get("PATH"))

    def profiles(self, action, data):
        with self.db.transaction() as db:
            if action == "list":
                return [json.loads(row["details"]) for row in db.execute("SELECT details FROM profiles ORDER BY name,id")]
            if action == "remove":
                db.execute("DELETE FROM profiles WHERE id=?", (data["id"],))
                return {"ok": True}
            if action == "save":
                identifier = data.get("id") or uuid4().hex
                name, host, user = [data[key].strip() for key in ("name", "host", "user")]
                if not name or len(name) > 120 or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_.-]{0,63}", user):
                    raise ValueError("Enter a connection name and valid SSH username.")
                try:
                    host = str(ipaddress.ip_address(host.strip("[]")))
                except ValueError:
                    if not re.fullmatch(r"[A-Za-z0-9][A-Za-z0-9.-]{0,252}", host):
                        raise ValueError("Enter a DNS hostname or IP address.") from None
                port = int(data.get("port") or 22)
                if not 1 <= port <= 65535:
                    raise ValueError("SSH port must be between 1 and 65535.")
                identity = data.get("identity", "").strip()
                if identity:
                    path = Path(identity).expanduser().resolve()
                    if not path.is_file():
                        raise ValueError("The selected SSH identity file does not exist.")
                    identity = str(path)
                profile = {"id": identifier, "name": name, "host": host, "port": port, "user": user,
                           "identity": identity, "directory": data.get("directory", "").strip() or "~"}
                db.execute("INSERT INTO profiles VALUES (?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,details=excluded.details",
                           (identifier, name, json.dumps(profile)))
                return profile
            row = db.execute("SELECT details FROM profiles WHERE id=?", (data["id"],)).fetchone()
            if row is None:
                raise ValueError("Choose a saved SSH connection.")
            return json.loads(row["details"])

    def argv(self, profile, interactive=False):
        if not self.tool:
            raise ValueError("Install OpenSSH to use remote development.")
        args = [self.tool, "-F", "/dev/null", "-p", str(profile["port"]), "-l", profile["user"],
                "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=yes", "-o", "UpdateHostKeys=no",
                "-o", "ForwardAgent=no", "-o", "ClearAllForwardings=yes", "-o", "ConnectTimeout=8",
                "-o", "ServerAliveInterval=15", "-o", "ServerAliveCountMax=2",
                "-o", "PreferredAuthentications=publickey", "-tt" if interactive else "-T"]
        if profile["identity"]:
            args.extend(("-o", "IdentitiesOnly=yes", "-i", profile["identity"]))
        return [*args, profile["host"]]

    def run(self, profile, remote, payload=None):
        with tempfile.TemporaryFile() as out, tempfile.TemporaryFile() as err:
            try:
                result = subprocess.run([*self.argv(profile), remote], input=payload or b"", stdout=out, stderr=err,
                                        timeout=25, env=self.env)
            except subprocess.TimeoutExpired as exc:
                raise ValueError("SSH timed out. Reconnect before retrying. Check the remote state before repeating a write.") from exc
            out.seek(0)
            stdout = out.read(4 * 1024 * 1024 + 1)
            err.seek(0)
            stderr = err.read(16000).decode("utf-8", errors="replace")
            if len(stdout) > 4 * 1024 * 1024:
                raise ValueError("Remote output exceeds 4 MiB.")
            if result.returncode == 255 and stderr:
                if "Host key verification failed" in stderr or "REMOTE HOST IDENTIFICATION HAS CHANGED" in stderr:
                    raise ValueError("Host key verification failed. Verify the host fingerprint with its administrator and configure OpenSSH known_hosts before retrying.")
                raise ValueError(stderr.strip())
            return {"status": result.returncode, "stdout": stdout.decode("utf-8", errors="replace"), "stderr": stderr}

    def action(self, action, data, profile):
        if action == "connect":
            result = self.run(profile, "pwd")
            if result["status"]:
                raise ValueError(result["stderr"] or "The remote shell did not start.")
            return {"connected": True, "home": result["stdout"].strip()}
        if action == "command":
            command = data["command"]
            if not isinstance(command, str) or not command.strip() or len(command) > 8000:
                raise ValueError("Enter a remote command of up to 8,000 characters.")
            return self.run(profile, command)
        if action not in ("browse", "read", "write"):
            raise ValueError("Unknown SSH workspace action.")
        path = data.get("path") or profile["directory"]
        if not isinstance(path, str) or len(path) > 8192 or "\0" in path:
            raise ValueError("Invalid remote path.")
        offset = data.get("offset", 0)
        if type(offset) is not int or not 0 <= offset <= 15000:
            raise ValueError("Remote directory page is out of range.")
        payload = {"action": action, "path": path, "offset": offset}
        if action == "write":
            content = data["text"]
            if not isinstance(content, str) or len(content.encode()) > 512 * 1024:
                raise ValueError("Remote files are limited to 512 KiB.")
            payload.update(text=content, revision=data["revision"])
        result = self.run(profile, shlex.join(["python3", "-I", "-c", REMOTE_HELPER]), json.dumps(payload).encode())
        if result["status"]:
            raise ValueError(result["stderr"].strip() or "Remote browsing and editing require Python 3 on the SSH host.")
        response = json.loads(result["stdout"])
        if response.get("error"):
            raise ValueError(response["error"])
        return response
