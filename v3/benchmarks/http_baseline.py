"""Measure loopback startup and note reads with an isolated synthetic vault."""
import argparse
import json
import os
from pathlib import Path
import socket
import statistics
import subprocess
import sys
import tempfile
import time
from urllib.request import Request, urlopen


def measure(app: Path, runs: int, size: int) -> dict:
    times = {"startup": [], "note": [], "tree": []}
    with tempfile.TemporaryDirectory() as directory:
        vault = Path(directory)
        for index in range(size):
            (vault / f"note-{index}.md").write_text(
                f"# Note {index}\n\nProject budget and release schedule.\n" * 12,
                encoding="utf-8",
            )
        for _ in range(runs):
            with socket.socket() as probe:
                probe.bind(("127.0.0.1", 0))
                port = probe.getsockname()[1]
            base = f"http://127.0.0.1:{port}"
            env = dict(os.environ, NOTES_DIR=directory, JOT_TOKEN="benchmark-fixture")
            start = time.perf_counter()
            process = subprocess.Popen(
                [sys.executable, str(app), "--serve", "--port", str(port)], env=env
            )
            try:
                for _ in range(500):
                    if process.poll() is not None:
                        raise RuntimeError(f"Server exited with status {process.returncode}")
                    try:
                        with urlopen(base + "/api/ping", timeout=1) as response:
                            response.read()
                        break
                    except OSError:
                        time.sleep(0.005)
                else:
                    raise RuntimeError("Server did not become ready")
                times["startup"].append(time.perf_counter() - start)
                for key, route in (
                    ("note", "/api/note?path=note-0.md"), ("tree", "/api/tree")
                ):
                    start = time.perf_counter()
                    request = Request(base + route, headers={"Cookie": "jot=benchmark-fixture"})
                    with urlopen(request, timeout=10) as response:
                        json.load(response)
                    times[key].append(time.perf_counter() - start)
            finally:
                process.terminate()
                process.wait(timeout=10)
    return {key: round(statistics.median(values) * 1000, 2) for key, values in times.items()}


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("app", type=Path)
    parser.add_argument("--runs", type=int, default=7)
    parser.add_argument("--notes", type=int, default=500)
    args = parser.parse_args()
    print(json.dumps(measure(args.app.resolve(), args.runs, args.notes)))
