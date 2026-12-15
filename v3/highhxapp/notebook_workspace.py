"""Owner-only coordination of Jupyter documents and local kernel sessions."""

from threading import Lock

from highhxapp.notebook_kernel import NotebookKernel
from highhxapp.notebook_store import NotebookStore

VARIABLES = """
print([(name, type(value).__name__) for name, value in list(globals().items())
       if not name.startswith('_') and name not in ('In', 'Out', 'get_ipython', 'exit', 'quit', 'open')][:300])
"""


class NotebookWorkspace:
    def __init__(self, root):
        self.store = NotebookStore(root)
        self.sessions = {}
        self.lock = Lock()
        self.files = Lock()

    def shutdown(self):
        with self.lock:
            kernels = list(self.sessions.values())
            self.sessions.clear()
        for kernel in kernels:
            if kernel.manager and kernel.pending:
                kernel.interrupt()
            try:
                kernel.executor.submit(kernel.close).result()
            finally:
                kernel.executor.shutdown(wait=True)

    def action(self, data):
        action = data.get("action")
        if action == "kernels":
            return NotebookKernel.discover()
        if action not in ("start", "restart", "interrupt", "stop", "run", "variables"):
            with self.files:
                return self.store.action(action, data)
        path = self.store.path(data["path"])
        if action in ("start", "restart"):
            if data.get("trusted") is not True:
                raise ValueError("Confirm that you trust this notebook before starting a kernel.")
            with self.lock:
                session = self.sessions.get(path)
                if session is None:
                    if len(self.sessions) >= 8:
                        raise ValueError("Close another notebook kernel before starting a new one.")
                    session = self.sessions[path] = NotebookKernel()
            try:
                session.dispatch(session.start, data["kernel"], path.parent)
            except Exception:
                with self.lock:
                    if session.manager is None and not session.pending and self.sessions.get(path) is session:
                        self.sessions.pop(path)
                        session.executor.shutdown(wait=False)
                raise
            return {"ok": True}
        with self.lock:
            session = self.sessions.get(path)
        if session is None:
            raise ValueError("Start a kernel for this notebook first.")
        if action == "interrupt":
            return session.interrupt()
        if action == "stop":
            session.dispatch(session.close)
            with self.lock:
                if self.sessions.get(path) is session and not session.pending and session.manager is None:
                    self.sessions.pop(path)
                    session.executor.shutdown(wait=False)
            return {"ok": True}
        if action == "variables":
            manager = session.manager
            if manager is None or manager.kernel_spec.language.lower() != "python":
                raise ValueError("Namespace inspection is available for Python kernels.")
            return session.dispatch(lambda: session.run(VARIABLES, inspect=True))
        return session.dispatch(session.run, data["source"])
