"""Debug profiles, adapter discovery, and project-scoped session ownership."""

from importlib.util import find_spec
from pathlib import Path
from threading import Lock
import subprocess
import sys

from highhxapp.debug_adapter import DebugAdapter
from highhxapp.lsp_language import locate

ACTIONS = {"threads", "stackTrace", "scopes", "variables", "evaluate", "pause", "continue",
           "stepIn", "next", "stepOut", "setBreakpoints"}


class DebugWorkspace:
    def __init__(self):
        self.sessions = {}
        self.starting = set()
        self.lock = Lock()

    def close(self):
        with self.lock:
            sessions, self.sessions = list(self.sessions.values()), {}
        for session in sessions:
            session.close(False)

    @staticmethod
    def defaults(env):
        lldb = locate(["lldb-dap"], env)
        if not lldb and sys.platform == "darwin":
            try:
                probe = subprocess.run(["/usr/bin/xcrun", "--find", "lldb-dap"], capture_output=True, text=True, timeout=4)
                lldb = probe.stdout.strip() if probe.returncode == 0 else None
            except (OSError, subprocess.TimeoutExpired):
                lldb = None
        return {
            "python": {"name": "Python (debugpy)", "command": [sys.executable, "-m", "debugpy.adapter"],
                       "installed": find_spec("debugpy") is not None, "install": "python3 -m pip install debugpy"},
            "native": {"name": "C / C++ / Rust (LLDB)", "command": [lldb or "lldb-dap"], "installed": bool(lldb),
                       "install": "Install LLVM lldb-dap or Apple Command Line Tools."},
            "custom": {"name": "Custom stdio adapter", "command": [], "installed": False,
                       "install": "Configure the installed adapter executable and arguments."},
        }

    @staticmethod
    def path(root, value):
        target = Path(value)
        if not target.is_absolute():
            target = root / target
        target = target.resolve()
        if not target.is_relative_to(root) or not target.is_file():
            raise ValueError("Choose a local file inside the open project.")
        return str(target)

    def breakpoints(self, root, data):
        if not isinstance(data, dict) or len(data) > 150:
            raise ValueError("Invalid breakpoint set.")
        output = {}
        for path, entries in data.items():
            if not isinstance(entries, list) or len(entries) > 300:
                raise ValueError("At most 300 breakpoints are supported per file.")
            allowed = {"line", "condition", "logMessage"}
            rows = []
            for entry in entries:
                if type(entry["line"]) is not int or not 1 <= entry["line"] <= 1_000_000 or set(entry) - allowed:
                    raise ValueError("Invalid breakpoint position or settings.")
                if any(not isinstance(entry[key], str) or len(entry[key]) > 4000 for key in set(entry) - {"line"}):
                    raise ValueError("Breakpoint conditions or logpoints are too long.")
                rows.append(entry)
            output[self.path(root, path)] = rows
        return output

    def start(self, root, environment, data):
        kind = data.get("kind")
        default = self.defaults(environment).get(kind)
        if default is None:
            raise ValueError("Choose a debugger adapter.")
        command = data.get("command") or default["command"]
        if not isinstance(command, list) or not 1 <= len(command) <= 40 or any(
                not isinstance(arg, str) or not arg or len(arg) > 3000 or "\0" in arg for arg in command):
            raise ValueError("Use a JSON array for the debugger executable and arguments.")
        tool = locate(command, environment)
        if not tool or (kind == "python" and command == default["command"] and not default["installed"]):
            raise ValueError("Debugger adapter unavailable. " + default["install"])
        intent = data.get("intent")
        if intent not in ("launch", "attach"):
            raise ValueError("Choose launch or attach.")
        settings = dict(data.get("settings", {}))
        if intent == "launch":
            if "program" in settings:
                settings["program"] = self.path(root, settings["program"])
            settings.setdefault("cwd", str(root))
            if kind == "python":
                settings["console"] = "internalConsole"
                settings.setdefault("redirectOutput", True)
            if kind == "native":
                settings["runInTerminal"] = False
        elif kind in ("python", "native"):
            pid_key = "processId" if kind == "python" else "pid"
            if type(settings.get(pid_key)) is not int or settings[pid_key] < 2:
                raise ValueError("Enter a valid local debug target process ID.")
        breakpoints = self.breakpoints(root, data.get("breakpoints", {}))
        with self.lock:
            for key in [key for key, session in self.sessions.items() if session.process.poll() is not None]:
                self.sessions.pop(key).close(False)
            if root in self.starting or (root not in self.sessions and len(self.sessions) + len(self.starting) >= 4):
                raise ValueError("Close a debugger session before starting another.")
            prior = self.sessions.pop(root, None)
            self.starting.add(root)
        try:
            if prior:
                prior.close(True)
            session = DebugAdapter([tool, *command[1:]], root, environment)
            capabilities = session.begin(kind, intent, settings, breakpoints)
            with self.lock:
                self.sessions[root] = session
            return capabilities
        finally:
            with self.lock:
                self.starting.discard(root)

    def action(self, root, env, data):
        action = data.get("action")
        if action == "discover":
            return self.defaults(env)
        if action == "start":
            return self.start(root, env, data)
        with self.lock:
            session = self.sessions.get(root)
        if not session:
            raise ValueError("Start a debugger session first.")
        if action == "poll":
            return session.poll(int(data.get("after", 0)))
        if action == "stop":
            session.close(True, data.get("terminate") is True)
            with self.lock:
                if self.sessions.get(root) is session:
                    self.sessions.pop(root)
            return {"stopped": True}
        if action not in ACTIONS:
            raise ValueError("Unknown debugger command.")
        arguments = data.get("arguments", {})
        if action == "setBreakpoints":
            paths = self.breakpoints(root, arguments)
            if len(paths) != 1:
                raise ValueError("Edit breakpoints for one file at a time.")
            return session.set_breakpoints(*next(iter(paths.items())))
        return session.request(action, arguments)
