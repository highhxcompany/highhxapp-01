"""Language Server Protocol connection, document versions, and events."""

from collections import OrderedDict, deque
import os
from pathlib import Path
from queue import Empty, Queue
import subprocess
from threading import Lock, RLock, Thread

from highhxapp.framed_protocol import encode_frame, read_frame
from highhxapp.lsp_language import language_id

CAPABILITIES = {
    "general": {"positionEncodings": ["utf-16"]},
    "workspace": {"workspaceFolders": True, "configuration": True, "workspaceEdit": {"documentChanges": True},
                  "symbol": {"dynamicRegistration": False}},
    "textDocument": {"synchronization": {"didSave": True},
        "completion": {"completionItem": {"snippetSupport": False}},
        "hover": {"contentFormat": ["markdown", "plaintext"]},
        "signatureHelp": {"signatureInformation": {"documentationFormat": ["plaintext", "markdown"]}},
        "documentSymbol": {"hierarchicalDocumentSymbolSupport": True},
        "definition": {"linkSupport": True}, "declaration": {"linkSupport": True},
        "implementation": {"linkSupport": True}, "publishDiagnostics": {"versionSupport": True},
        "codeAction": {"codeActionLiteralSupport": {"codeActionKind": {"valueSet": ["", "quickfix", "refactor", "source"]}}},
        "semanticTokens": {"requests": {"full": True}, "formats": ["relative"],
            "tokenTypes": ["namespace", "type", "class", "enum", "interface", "struct", "typeParameter", "parameter",
                           "variable", "property", "enumMember", "event", "function", "method", "macro", "keyword",
                           "modifier", "comment", "string", "number", "regexp", "operator", "decorator"],
            "tokenModifiers": ["declaration", "definition", "readonly", "static", "deprecated", "abstract",
                               "async", "modification", "documentation", "defaultLibrary"]}}
}


class LspSession:
    def __init__(self, root, language, command, environment):
        self.root, self.language = root, language
        self.documents = {}
        self.diagnostics = OrderedDict()
        self.pending = {}
        self.serial = 0
        self.guard = RLock()
        self.writer = Lock()
        self.document_lock = Lock()
        self.errors = deque(maxlen=50)
        self.settings = {}
        self.capabilities = {}
        self.failure = ""
        self.process = subprocess.Popen(command, cwd=root, env=environment, stdin=subprocess.PIPE, stdout=subprocess.PIPE,
                                        stderr=subprocess.PIPE, start_new_session=True)
        self.reader = Thread(target=self.read_loop, daemon=True, name="lsp-messages")
        self.errors_reader = Thread(target=self.read_errors, daemon=True, name="lsp-errors")
        self.reader.start()
        self.errors_reader.start()
        try:
            info = self.rpc("initialize", {"processId": os.getpid(), "rootUri": root.as_uri(), "capabilities": CAPABILITIES,
                                           "clientInfo": {"name": "HIGHHXAPP"},
                                           "workspaceFolders": [{"uri": root.as_uri(), "name": root.name}]}, timeout=20)
            self.capabilities = info["capabilities"]
            if self.capabilities.get("positionEncoding") not in (None, "utf-16"):
                raise ValueError("This language server did not negotiate UTF-16 positions.")
            self.notify("initialized", {})
        except Exception:
            self.close(graceful=False)
            raise

    @property
    def alive(self):
        return self.process.poll() is None and not self.failure

    def send(self, packet):
        with self.writer:
            if not self.alive:
                raise ValueError("Language server stopped. Restart it from Language tools.")
            try:
                self.process.stdin.write(encode_frame({"jsonrpc": "2.0", **packet}))
                self.process.stdin.flush()
            except (BrokenPipeError, OSError) as exc:
                raise ValueError("Language server input closed. Restart it from Language tools.") from exc

    def notify(self, method, params):
        self.send({"method": method, "params": params})

    def rpc(self, method, params=None, timeout=10):
        result = Queue(maxsize=1)
        with self.guard:
            if len(self.pending) >= 20:
                raise ValueError("Too many outstanding language server requests.")
            self.serial += 1
            key = self.serial
            self.pending[key] = result
        try:
            message = {"id": key, "method": method}
            if params is not None:
                message["params"] = params
            self.send(message)
            try:
                response = result.get(timeout=timeout)
            except Empty as exc:
                if self.alive:
                    self.notify("$/cancelRequest", {"id": key})
                raise ValueError("Language server request timed out.") from exc
            if "error" in response:
                raise ValueError(response["error"].get("message", "Language server request failed."))
            return response.get("result")
        finally:
            with self.guard:
                self.pending.pop(key, None)

    def read_errors(self):
        with self.process.stderr as stream:
            for line in iter(lambda: stream.readline(2048), b""):
                self.errors.append(line.decode("utf-8", errors="replace").rstrip())

    def read_loop(self):
        try:
            with self.process.stdout as stream:
                while True:
                    message = read_frame(stream)
                    if message is None:
                        break
                    if "method" in message:
                        self.incoming(message)
                    elif "id" in message:
                        with self.guard:
                            waiting = self.pending.get(message["id"])
                            if waiting is not None and waiting.empty():
                                waiting.put_nowait(message)
        except (ValueError, OSError, AttributeError, TypeError) as error:
            self.failure = str(error)
        finally:
            self.failure = self.failure or "Language server connection closed."
            with self.guard:
                for waiting in self.pending.values():
                    if waiting.empty():
                        waiting.put_nowait({"error": {"message": self.failure}})

    def incoming(self, message):
        method, params = message["method"], message.get("params") or {}
        if "id" in message:
            if method == "workspace/configuration":
                response = {"result": [self.settings.get(item.get("section"), {}) for item in params.get("items", [])]}
            elif method == "workspace/workspaceFolders":
                response = {"result": [{"uri": self.root.as_uri(), "name": self.root.name}]}
            elif method == "workspace/applyEdit":
                response = {"result": {"applied": False, "failureReason": "Workspace edits require user review."}}
            elif method in ("window/workDoneProgress/create", "window/showMessageRequest"):
                response = {"result": None}
            else:
                response = {"error": {"code": -32601, "message": "Client method is unavailable."}}
            self.send({"id": message["id"], **response})
        elif method == "textDocument/publishDiagnostics":
            uri = params.get("uri")
            if isinstance(uri, str):
                with self.guard:
                    self.diagnostics[uri] = {"version": params.get("version"), "items": params.get("diagnostics", [])[:500]}
                    self.diagnostics.move_to_end(uri)
                    while len(self.diagnostics) > 100:
                        self.diagnostics.popitem(last=False)

    def path(self, filename):
        p = Path(filename)
        if not p.is_absolute():
            raise ValueError("Choose a document from the code project.")
        resolved = p.resolve()
        if resolved != p or not resolved.is_relative_to(self.root):
            raise ValueError("The document must be inside the code project.")
        return resolved

    def synchronize(self, filename, text, saved=False, language=None):
        uri = self.path(filename).as_uri()
        if not isinstance(text, str) or len(text.encode()) > 2 * 1024 * 1024:
            raise ValueError("Language tools support documents up to 2 MiB.")
        sync = self.capabilities.get("textDocumentSync", 0)
        configuration = sync if isinstance(sync, dict) else {"openClose": bool(sync), "change": sync, "save": bool(sync)}
        with self.document_lock:
            previous = self.documents.get(uri)
            if previous is None:
                if len(self.documents) >= 80:
                    raise ValueError("Close an editor tab before opening another language document.")
                version = 1
                if configuration.get("openClose"):
                    self.notify("textDocument/didOpen", {"textDocument": {"uri": uri, "languageId": language_id(language or self.language, Path(filename)),
                                                                          "version": version, "text": text}})
            else:
                version, original = previous
                if original != text and configuration.get("change"):
                    version += 1
                    change = {"text": text}
                    if configuration["change"] == 2:
                        lines = original.split("\n")
                        last = lines[-1].rstrip("\r")
                        change["range"] = {"start": {"line": 0, "character": 0},
                                           "end": {"line": len(lines)-1, "character": len(last.encode("utf-16-le"))//2}}
                    self.notify("textDocument/didChange", {"textDocument": {"uri": uri, "version": version}, "contentChanges": [change]})
            self.documents[uri] = (version, text)
            if saved and configuration.get("save"):
                params = {"textDocument": {"uri": uri}}
                if isinstance(configuration["save"], dict) and configuration["save"].get("includeText"):
                    params["text"] = text
                self.notify("textDocument/didSave", params)
            return uri, version

    def did_close(self, filename):
        uri = self.path(filename).as_uri()
        sync = self.capabilities.get("textDocumentSync", 0)
        with self.document_lock:
            opened = self.documents.pop(uri, None)
            if opened and (sync.get("openClose") if isinstance(sync, dict) else sync):
                self.notify("textDocument/didClose", {"textDocument": {"uri": uri}})
            with self.guard:
                self.diagnostics.pop(uri, None)

    def close(self, graceful=True):
        if graceful and self.alive:
            try:
                self.rpc("shutdown", timeout=3)
                self.notify("exit", None)
                self.process.wait(timeout=2)
            except (ValueError, subprocess.TimeoutExpired):
                self.process.kill()
        elif self.process.poll() is None:
            self.process.kill()
        self.process.wait(timeout=4)
        self.process.stdin.close()
