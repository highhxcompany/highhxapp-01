"""Docker CLI adapter for the owner-only development workspace."""

import json
from pathlib import Path
import re
import shutil
import subprocess
import tempfile

IDENT = re.compile(r"[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}")
IMAGE = re.compile(r"[A-Za-z0-9][A-Za-z0-9_./:@-]{0,254}")
KINDS = ("container", "image", "volume", "network")


class DockerWorkspace:
    def __init__(self, environment):
        self.environment = environment
        self.tool = shutil.which("docker", path=environment.get("PATH"))
        if not self.tool:
            bundled = Path("/Applications/Docker.app/Contents/Resources/bin/docker")
            self.tool = str(bundled) if bundled.is_file() else None

    @staticmethod
    def valid(value, pattern=IDENT):
        if not isinstance(value, str) or not pattern.fullmatch(value):
            raise ValueError("Enter a valid Docker name or identifier.")
        return value

    def command(self, *args, cwd=None, timeout=20):
        if not self.tool:
            raise ValueError("Install Docker and make its CLI available to HIGHHXAPP.")
        with tempfile.TemporaryFile() as output, tempfile.TemporaryFile() as errors:
            try:
                process = subprocess.run([self.tool, *args], stdin=subprocess.DEVNULL,
                                         stdout=output, stderr=errors, timeout=timeout,
                                         cwd=cwd, env=self.environment)
            except subprocess.TimeoutExpired as exc:
                raise ValueError("Docker command timed out. Check its current state before retrying.") from exc
            errors.seek(0)
            if process.returncode:
                message = errors.read(5000).decode("utf-8", errors="replace").strip()
                raise ValueError(message or f"Docker exited with status {process.returncode}.")
            output.seek(0)
            content = output.read(1024 * 1024 + 1)
            if len(content) > 1024 * 1024:
                raise ValueError("Docker command output exceeds 1 MiB.")
            return content.decode("utf-8", errors="replace")

    @staticmethod
    def json_rows(payload):
        text = payload.strip()
        if not text:
            return []
        if text.startswith("["):
            return json.loads(text)
        return [json.loads(line) for line in text.splitlines() if line.strip()]

    def terminal(self, identifier):
        if not self.tool:
            raise ValueError("The Docker CLI is unavailable.")
        return [self.tool, "container", "exec", "-it", self.valid(identifier), "/bin/sh"]

    def create_container(self, data):
        args = ["container", "create"]
        name = data.get("name")
        if name:
            args.extend(("--name", self.valid(name)))
        ports = data.get("ports", [])
        if not isinstance(ports, list) or len(ports) > 30:
            raise ValueError("Specify up to 30 port mappings.")
        for mapping in ports:
            host, separator, target = mapping.partition(":")
            target_port, _, protocol = target.partition("/")
            if (not separator or not host.isdecimal() or not target_port.isdecimal()
                    or not 1 <= int(host) <= 65535 or not 1 <= int(target_port) <= 65535
                    or protocol not in ("", "tcp", "udp")):
                raise ValueError("Use local port mappings like 8080:80 or 5353:53/udp.")
            args.extend(("--publish", "127.0.0.1:" + mapping))
        environment = data.get("environment", [])
        if not isinstance(environment, list) or len(environment) > 70:
            raise ValueError("Provide up to 70 environment variables.")
        env_lines = []
        for item in environment:
            key, separator, value = item.partition("=")
            if not separator or not re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", key) or len(value) > 4096 or any(ch in value for ch in "\0\r\n"):
                raise ValueError("Enter container environment variables as NAME=value.")
            env_lines.append(item)
        command = data.get("command", [])
        if not isinstance(command, list) or len(command) > 64 or any(
                not isinstance(item, str) or len(item) > 2000 for item in command):
            raise ValueError("Provide a JSON array of command arguments.")
        # Docker handles the image boundary. Command arguments are never interpreted by the host shell.
        with tempfile.TemporaryDirectory(prefix="highhx-docker-") as folder:
            if env_lines:
                env_file = Path(folder) / "container.env"
                with env_file.open("x", encoding="utf-8") as stream:
                    stream.write("\n".join(env_lines) + "\n")
                args.extend(("--env-file", str(env_file)))
            return {"id": self.command(*args, self.valid(data["image"], IMAGE), *command, timeout=180).strip()}

    def compose(self, data, directory):
        path = Path(data.get("file", ""))
        if not path.name or path.is_absolute() or any(part.startswith(".") for part in path.parts):
            raise ValueError("Choose a Compose YAML file inside the open project.")
        candidate = directory / path
        if candidate.resolve() != candidate or candidate.suffix not in (".yaml", ".yml") or not candidate.is_file():
            raise ValueError("Select a local Compose YAML file in the project.")
        action = data["operation"]
        args = ["compose", "--project-directory", str(candidate.parent), "-f", str(candidate)]
        if action == "services":
            return {"items": self.json_rows(self.command(*args, "ps", "-a", "--format", "json", cwd=candidate.parent))}
        if action == "logs":
            return {"text": self.command(*args, "logs", "--no-color", "--tail", "150", cwd=candidate.parent)}
        if action not in ("up", "stop", "down", "restart") or data.get("confirmed") is not True:
            raise ValueError("Confirm the Compose action from the workspace.")
        args.extend(("up", "-d") if action == "up" else (action,))
        return {"text": self.command(*args, cwd=candidate.parent, timeout=180)}

    def action(self, data, directory=None):
        action, kind = data.get("action"), data.get("kind", "container")
        if action == "compose":
            return self.compose(data, directory)
        if kind not in KINDS:
            raise ValueError("Unknown Docker resource type.")
        if action == "list":
            extra = ("--all",) if kind == "container" else ()
            return {"items": self.json_rows(self.command(kind, "ls", *extra, "--format", "json"))}
        if action == "create":
            return self.create_container(data)
        if action == "stats":
            return {"items": self.json_rows(self.command("container", "stats", "--no-stream", "--format", "json"))}
        if action == "ports":
            identifier = self.valid(data["id"])
            output = self.command("inspect", "--type", "container", "--format", "{{json .NetworkSettings.Ports}}", identifier)
            return {"ports": json.loads(output) or {}}
        if action == "logs":
            with tempfile.TemporaryFile() as output:
                if not self.tool:
                    raise ValueError("The Docker CLI is unavailable.")
                identifier = self.valid(data["id"])
                try:
                    result = subprocess.run([self.tool, "container", "logs", "--tail", "200", "--timestamps", identifier],
                                            stdout=output, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                                            env=self.environment, timeout=20)
                except subprocess.TimeoutExpired as exc:
                    raise ValueError("Docker logs timed out.") from exc
                size = output.tell()
                output.seek(max(0, size - 512 * 1024))
                text = output.read().decode("utf-8", errors="replace")
                if result.returncode:
                    raise ValueError(text[:5000] or "Docker logs failed.")
                return {"text": text}
        if action == "pull" and kind == "image":
            return {"text": self.command("image", "pull", self.valid(data["id"], IMAGE), timeout=180)}
        if action == "new" and kind in ("volume", "network"):
            return {"text": self.command(kind, "create", self.valid(data["id"]))}
        if action == "remove":
            if data.get("confirmed") is not True:
                raise ValueError("Confirm resource removal.")
            return {"text": self.command(kind, "rm", self.valid(data["id"], IMAGE if kind == "image" else IDENT))}
        if kind == "container" and action in ("start", "stop", "restart"):
            return {"text": self.command(kind, action, self.valid(data["id"]), timeout=45)}
        raise ValueError("Unknown Docker workspace action.")
