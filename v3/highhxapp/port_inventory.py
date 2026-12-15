"""Discover TCP listeners and revalidate process identity before stopping them."""

import os
import signal
import subprocess

from .lsp_language import locate


class PortInventory:
    def __init__(self, environment):
        self.environment = environment

    def command(self, arguments, *, allow_empty=False):
        tool = locate(arguments, self.environment)
        if not tool:
            raise ValueError(f"Install {arguments[0]} to manage local listening ports.")
        result = subprocess.run([tool, *arguments[1:]], env=self.environment, capture_output=True, text=True, timeout=7)
        if result.returncode and not (allow_empty and result.returncode == 1 and not result.stderr):
            raise ValueError(result.stderr.strip() or f"{arguments[0]} could not inspect the system.")
        return result.stdout

    def list(self):
        output = self.command(["lsof", "-nP", "-iTCP", "-sTCP:LISTEN", "-Fpcn"], allow_empty=True)
        pid, name, results = None, "", []
        for line in output.splitlines():
            if line.startswith("p") and line[1:].isdecimal():
                pid, name = int(line[1:]), ""
            elif line.startswith("c"):
                name = line[1:]
            elif pid and line.startswith("n"):
                results.append({"address": line[1:], "pid": pid, "name": name})
        return results[:1000]

    def identity(self, pid):
        if type(pid) is not int or pid <= 1 or pid in {os.getpid(), os.getppid()}:
            raise ValueError("Choose an eligible local process.")
        output = self.command(["ps", "-p", str(pid), "-o", "uid=", "-o", "lstart="])
        fields = output.strip().split(None, 1)
        if len(fields) != 2 or int(fields[0]) != os.getuid():
            raise ValueError("Only your own running processes can be stopped.")
        return fields[1]

    def stop(self, pid, address, expected):
        identity = self.identity(pid)
        if identity != expected or not any(row["pid"] == pid and row["address"] == address for row in self.list()):
            raise ValueError("The listener changed. Refresh the port inventory.")
        if self.identity(pid) != identity:
            raise ValueError("The process changed before it could be stopped.")
        os.kill(pid, signal.SIGTERM)
        return {"ok": True}
