"""Local Jupyter kernel lifecycle with one worker per active notebook."""

from concurrent.futures import ThreadPoolExecutor
import json
from queue import Empty
from threading import Lock
from time import monotonic


class NotebookKernel:
    def __init__(self):
        self.executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="notebook")
        self.manager = self.client = None
        self.guard = Lock()
        self.pending = False

    @staticmethod
    def library():
        try:
            from jupyter_client import KernelManager
            from jupyter_client.kernelspec import KernelSpecManager
        except ImportError as exc:
            raise ValueError("Install kernel support in HIGHHXAPP's Python environment with python3 -m pip install 'jupyter_client>=8,<9' ipykernel.") from exc
        return KernelManager, KernelSpecManager

    @classmethod
    def discover(cls):
        try:
            _, specs = cls.library()
        except ValueError as error:
            return {"kernels": [], "error": str(error)}
        return {"kernels": [{"name": name, "display": entry["spec"]["display_name"],
                             "language": entry["spec"]["language"]} for name, entry in specs().get_all_specs().items()]}

    def start(self, name, cwd):
        manager_class, specs = self.library()
        if name not in specs().find_kernel_specs():
            raise ValueError("Select an installed Jupyter kernel.")
        self.close()
        manager = manager_class(kernel_name=name)
        client = None
        try:
            manager.start_kernel(cwd=str(cwd))
            client = manager.blocking_client()
            client.start_channels(stdin=False)
            client.wait_for_ready(timeout=20)
        except Exception:
            if client:
                client.stop_channels()
            if manager.has_kernel:
                manager.shutdown_kernel(now=True)
            raise
        self.manager, self.client = manager, client

    def close(self):
        manager, client = self.manager, self.client
        self.manager = self.client = None
        if client:
            client.stop_channels()
        if manager and manager.has_kernel:
            manager.shutdown_kernel(now=True)

    def interrupt(self):
        manager = self.manager
        if manager is None:
            raise ValueError("The notebook has no active kernel.")
        manager.interrupt_kernel()
        return {"ok": True}

    def dispatch(self, function, *args):
        with self.guard:
            if self.pending:
                raise ValueError("A kernel operation is already running for this notebook.")
            self.pending = True
        try:
            return self.executor.submit(function, *args).result()
        finally:
            with self.guard:
                self.pending = False

    def run(self, source, *, inspect=False):
        client = self.client
        if client is None:
            raise ValueError("Start a kernel before executing code.")
        if not isinstance(source, str) or len(source) > 250000:
            raise ValueError("Cell source is limited to 250,000 characters.")
        message = client.execute(source, store_history=not inspect, allow_stdin=False, stop_on_error=True)
        results = []
        displays = {}
        count = None
        total = 0
        ok = True
        clear = False
        deadline = monotonic() + 120
        while monotonic() < deadline:
            try:
                msg = client.get_iopub_msg(timeout=min(1, max(.01, deadline - monotonic())))
            except Empty:
                if not self.manager.is_alive():
                    raise ValueError("Jupyter kernel exited during execution.")
                continue
            if msg.get("parent_header", {}).get("msg_id") != message:
                continue
            content, kind = msg["content"], msg["msg_type"]
            if kind == "status" and content.get("execution_state") == "idle":
                return {"outputs": results, "execution_count": count, "ok": ok}
            if kind == "execute_input":
                count = content.get("execution_count")
            if kind == "clear_output":
                clear = bool(content.get("wait"))
                if not clear:
                    results.clear()
                    displays.clear()
            if kind not in ("stream", "display_data", "execute_result", "error", "update_display_data"):
                continue
            if clear:
                results.clear()
                displays.clear()
                clear = False
            display = content.get("transient", {}).get("display_id")
            content = {key: value for key, value in content.items() if key != "transient"}
            content["output_type"] = "display_data" if kind == "update_display_data" else kind
            total += len(json.dumps(content, ensure_ascii=False).encode())
            if total > 4 * 1024 * 1024 or len(results) >= 1000:
                self.interrupt()
                raise ValueError("Cell output exceeds the notebook output limit.")
            ok = ok and kind != "error"
            if kind == "update_display_data" and display in displays:
                results[displays[display]] = content
            elif kind != "update_display_data":
                if display:
                    displays[display] = len(results)
                results.append(content)
        self.interrupt()
        raise ValueError("Cell exceeded the 120-second execution limit and was interrupted.")
