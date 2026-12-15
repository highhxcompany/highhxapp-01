"""Local Debug Adapter Protocol client using a real stdio adapter."""

from collections import deque
from contextlib import suppress
from queue import Empty, Queue
import subprocess
from threading import Event, Lock, RLock, Thread
from time import monotonic

from highhxapp.framed_protocol import encode_frame, read_frame


class DebugAdapter:
    def __init__(self, command, root, environment):
        self.guard = RLock()
        self.writer = Lock()
        self.pending = {}
        self.serial = 0
        self.revision = 0
        self.events = deque(maxlen=300)
        self.initialized = Event()
        self.available = True
        self.capabilities = {}
        self.process = subprocess.Popen(command, cwd=root, env=environment, stdin=subprocess.PIPE,
                                        stdout=subprocess.PIPE, stderr=subprocess.PIPE, start_new_session=True)
        Thread(target=self.read, name="debug-adapter-messages", daemon=True).start()
        Thread(target=self.stderr, name="debug-adapter-stderr", daemon=True).start()

    def event(self, name, body):
        if name == "output":
            body = {**body, "output": str(body.get("output", ""))[:8000]}
        with self.guard:
            self.revision += 1
            self.events.append({"id": self.revision, "event": name, "body": body})

    def read(self):
        try:
            with self.process.stdout as stream:
                while self.available:
                    message = read_frame(stream)
                    if message is None:
                        break
                    kind = message.get("type")
                    if kind == "response":
                        with self.guard:
                            waiting = self.pending.get(message.get("request_seq"))
                            if waiting and waiting.empty():
                                waiting.put_nowait(message)
                    elif kind == "event":
                        name, body = message.get("event"), message.get("body") or {}
                        self.event(name, body)
                        if name == "initialized":
                            self.initialized.set()
                    elif kind == "request":
                        self.send({"type": "response", "request_seq": message["seq"], "command": message["command"],
                                   "success": False, "message": "This client does not delegate terminal launches to adapters."})
        except (ValueError, OSError, TypeError, KeyError) as error:
            self.event("workspaceError", {"message": str(error)})
        finally:
            self.available = False
            self.initialized.set()
            with self.guard:
                for waiting in self.pending.values():
                    if waiting.empty():
                        waiting.put_nowait({"success": False, "message": "The debug adapter disconnected."})

    def stderr(self):
        with self.process.stderr as stream:
            while line := stream.readline(4096):
                self.event("output", {"category": "stderr", "output": line.decode("utf-8", errors="replace")})

    def send(self, fields, register=None):
        with self.writer:
            if not self.available or self.process.poll() is not None:
                raise ValueError("The debug adapter is disconnected.")
            self.serial += 1
            identifier = self.serial
            if register:
                with self.guard:
                    if len(self.pending) >= 15:
                        raise ValueError("Too many active debugger requests.")
                    self.pending[identifier] = register
            try:
                self.process.stdin.write(encode_frame({"seq": identifier, **fields}))
                self.process.stdin.flush()
            except Exception:
                with self.guard:
                    self.pending.pop(identifier, None)
                raise
            return identifier

    def reply(self, identifier, queue, timeout):
        try:
            try:
                message = queue.get(timeout=timeout)
            except Empty as exc:
                raise ValueError("The debug adapter did not answer in time.") from exc
            if not message.get("success"):
                raise ValueError(message.get("message") or "Debug adapter request failed.")
            return message.get("body") or {}
        finally:
            with self.guard:
                self.pending.pop(identifier, None)

    def request(self, command, arguments=None, timeout=10):
        queue = Queue(maxsize=1)
        key = self.send({"type": "request", "command": command, "arguments": arguments or {}}, queue)
        return self.reply(key, queue, timeout)

    def begin(self, kind, intent, settings, breakpoints):
        try:
            self.capabilities = self.request("initialize", {
                "adapterID": kind, "clientID": "highhxapp", "clientName": "HIGHHXAPP",
                "linesStartAt1": True, "columnsStartAt1": True, "pathFormat": "path",
                "supportsRunInTerminalRequest": False, "supportsVariableType": True,
                "supportsVariablePaging": True, "supportsProgressReporting": False,
            })
            Thread(target=self.launch, args=(intent, settings, breakpoints), name="debug-adapter-launch", daemon=True).start()
            return self.capabilities
        except Exception:
            self.close(False)
            raise

    def launch(self, intent, settings, breakpoints):
        queue = Queue(maxsize=1)
        key = None
        try:
            key = self.send({"type": "request", "command": intent, "arguments": settings}, queue)
            deadline = monotonic() + 20
            while not self.initialized.wait(.2):
                with queue.mutex:
                    failed = bool(queue.queue and not queue.queue[0].get("success"))
                if failed:
                    self.reply(key, queue, 1)
                if monotonic() >= deadline:
                    raise ValueError("The adapter did not initialize the debug target.")
            if not self.available:
                self.reply(key, queue, 1)
            for path, rows in breakpoints.items():
                self.set_breakpoints(path, rows)
            if self.capabilities.get("supportsConfigurationDoneRequest"):
                self.request("configurationDone")
            self.reply(key, queue, 20)
            self.event("workspaceReady", {})
        except (ValueError, OSError) as error:
            self.event("workspaceError", {"message": str(error)})
        finally:
            with self.guard:
                self.pending.pop(key, None)

    def set_breakpoints(self, filename, rows):
        result = self.request("setBreakpoints", {"source": {"path": filename}, "breakpoints": rows, "sourceModified": False})
        self.event("workspaceBreakpoints", {"path": filename, "breakpoints": result.get("breakpoints", [])})
        return result

    def poll(self, after):
        with self.guard:
            return {"events": [row for row in self.events if row["id"] > after], "revision": self.revision,
                    "alive": self.available and self.process.poll() is None}

    def close(self, graceful=True, terminate=False):
        if graceful and self.available:
            with suppress(ValueError, OSError):
                self.request("disconnect", {"terminateDebuggee": terminate}, timeout=4)
        if self.process.poll() is None:
            self.process.terminate()
            try:
                self.process.wait(timeout=3)
            except subprocess.TimeoutExpired:
                self.process.kill()
                self.process.wait(timeout=3)
        self.available = False
        self.process.stdin.close()
