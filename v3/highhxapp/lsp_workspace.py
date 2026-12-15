"""Local LSP session registry and narrow editor-facing methods."""

from threading import Lock
from urllib.parse import urlsplit, unquote

from highhxapp.lsp_language import BY_KEY, LANGUAGES, locate
from highhxapp.lsp_session import LspSession

FEATURES = {
    "completion": ("textDocument/completion", "completionProvider"),
    "hover": ("textDocument/hover", "hoverProvider"),
    "signature": ("textDocument/signatureHelp", "signatureHelpProvider"),
    "definition": ("textDocument/definition", "definitionProvider"),
    "declaration": ("textDocument/declaration", "declarationProvider"),
    "implementation": ("textDocument/implementation", "implementationProvider"),
    "references": ("textDocument/references", "referencesProvider"),
    "outline": ("textDocument/documentSymbol", "documentSymbolProvider"),
    "symbols": ("workspace/symbol", "workspaceSymbolProvider"),
    "rename": ("textDocument/rename", "renameProvider"),
    "actions": ("textDocument/codeAction", "codeActionProvider"),
    "format": ("textDocument/formatting", "documentFormattingProvider"),
    "semantic": ("textDocument/semanticTokens/full", "semanticTokensProvider"),
}


def local_path(uri):
    result = urlsplit(uri)
    if result.scheme != "file" or result.netloc or result.query or result.fragment:
        raise ValueError("Only local project files can be opened from language tools.")
    path = unquote(result.path)
    if "\0" in path:
        raise ValueError("Invalid language server document URI.")
    return path


class LanguageWorkspace:
    def __init__(self):
        self.sessions = {}
        self.creating = set()
        self.lock = Lock()

    def shutdown(self):
        with self.lock:
            sessions, self.sessions = list(self.sessions.values()), {}
        for session in sessions:
            session.close(graceful=False)

    def action(self, root, env, data):
        action = data["action"]
        if action == "discover":
            return [{"key": language.key, "name": language.label, "extensions": language.extensions,
                     "command": language.command, "installed": bool(locate(language.command, env)),
                     "install": language.install} for language in LANGUAGES]
        language = BY_KEY.get(data.get("language"))
        if language is None:
            raise ValueError("Choose a supported language.")
        key = root, language.command[0]
        if action in ("start", "restart"):
            command = data.get("command") or language.command
            if not isinstance(command, (list, tuple)) or not 1 <= len(command) <= 40 or any(
                    not isinstance(arg, str) or not arg or len(arg) > 2000 or "\0" in arg for arg in command):
                raise ValueError("Enter the server command as a JSON array of arguments.")
            tool = locate(command, env)
            if not tool:
                raise ValueError("Language server not found. " + language.install)
            with self.lock:
                if key in self.creating:
                    raise ValueError("This language server is already starting.")
                living = self.sessions.get(key)
                if action == "start" and living and living.alive:
                    return living.capabilities
                if not living and len(self.sessions) + len(self.creating) >= 8:
                    raise ValueError("Stop a language server before starting another.")
                self.creating.add(key)
            try:
                if living:
                    living.close()
                session = LspSession(root, language, [tool, *command[1:]], env)
                with self.lock:
                    self.sessions[key] = session
                return session.capabilities
            finally:
                with self.lock:
                    self.creating.discard(key)
        with self.lock:
            session = self.sessions.get(key)
        if action == "stop":
            if session:
                with self.lock:
                    self.sessions.pop(key, None)
                session.close()
            return {"stopped": True}
        if not session or not session.alive:
            raise ValueError("Language server is offline. Start or restart it from Language tools.")
        if action == "close":
            session.did_close(data["path"])
            return {"closed": True}
        if action == "location":
            filename = local_path(data["uri"])
            return {"path": str(session.path(filename))}
        if action == "command":
            command = data["command"]
            if command not in session.capabilities.get("executeCommandProvider", {}).get("commands", []):
                raise ValueError("The language server did not advertise that command.")
            return session.rpc("workspace/executeCommand", {"command": command, "arguments": data.get("arguments", [])})
        if action == "symbols":
            if not session.capabilities.get("workspaceSymbolProvider"):
                raise ValueError("The language server does not support workspace symbols.")
            return session.rpc("workspace/symbol", {"query": data.get("query", "")})
        if action not in ("sync", "diagnostics", *FEATURES):
            raise ValueError("Unknown language feature.")
        uri, version = session.synchronize(data["path"], data["text"], data.get("saved", False), language)
        if action == "sync":
            return {"version": version}
        if action == "diagnostics":
            if session.capabilities.get("diagnosticProvider") and data.get("pull") is True:
                result = session.rpc("textDocument/diagnostic", {"textDocument": {"uri": uri}})
                return {"items": result.get("items", []), "version": version}
            with session.guard:
                result = session.diagnostics.get(uri) or {"items": [], "version": version}
                if result["version"] is not None and result["version"] != version:
                    return {"items": [], "version": version}
                return result
        method, capability = FEATURES[action]
        provider = session.capabilities.get(capability)
        if not provider or (action == "semantic" and not provider.get("full")):
            raise ValueError("The language server does not advertise this feature.")
        params = {"textDocument": {"uri": uri}}
        if action in ("completion", "hover", "signature", "definition", "declaration", "implementation", "references", "rename"):
            params["position"] = data["position"]
        if action == "rename":
            params["newName"] = data["newName"]
        if action == "references":
            params["context"] = {"includeDeclaration": True}
        if action == "actions":
            params["range"] = data["range"]
            params["context"] = {"diagnostics": data.get("diagnostics", [])}
        if action == "format":
            params["options"] = {"tabSize": 4, "insertSpaces": True}
        result = session.rpc(method, params)
        if action == "semantic":
            return {"data": (result or {}).get("data", []), "legend": provider["legend"]}
        return result
