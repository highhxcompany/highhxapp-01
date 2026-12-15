"""Compare fresh-process imports and note storage with 500 isolated documents."""
import json
import os
from pathlib import Path
import statistics
import subprocess
import sys
import tempfile
import time


def measure(app: Path) -> dict[str, float]:
    code = """
import json, sys, time
start = time.perf_counter()
import app
loaded = time.perf_counter()
app.safe('Inbox/note-0.md').read_text(encoding='utf-8')
opened = time.perf_counter()
app.tree()
indexed = time.perf_counter()
print(json.dumps([loaded-start, opened-loaded, indexed-opened]))
"""
    samples = []
    with tempfile.TemporaryDirectory() as root:
        inbox = Path(root, "Inbox")
        inbox.mkdir()
        for index in range(500):
            (inbox / f"note-{index}.md").write_text(
                f"# Note {index}\n\nProject budget and release schedule.\n" * 12,
                encoding="utf-8",
            )
        for _ in range(11):
            start = time.perf_counter()
            result = subprocess.check_output(
                [sys.executable, "-c", code],
                cwd=app.parent, env=dict(os.environ, NOTES_DIR=root, PYTHONDONTWRITEBYTECODE="1"),
            )
            samples.append([time.perf_counter() - start, *json.loads(result)])
    return {
        name: round(statistics.median(column) * 1000, 3)
        for name, column in zip(("process", "import", "read_note", "build_tree"), zip(*samples))
    }


if __name__ == "__main__":
    print(json.dumps(measure(Path(sys.argv[1]).resolve())))
