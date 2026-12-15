"""Measure cold indexing and warm phrase queries over isolated fixture notes."""

import json
from pathlib import Path
import statistics
import sys
import tempfile
import time


def benchmark() -> dict[str, float]:
    with tempfile.TemporaryDirectory() as root:
        import os

        os.environ["NOTES_DIR"] = root
        sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
        from highhxapp.search import NoteSearch

        folder = Path(root) / "Bench"
        folder.mkdir()
        for i in range(500):
            (folder / f"Note {i}.md").write_text(
                f"# Note {i}\nBudget and release schedule for milestone {i}.\n" * 12,
                encoding="utf-8",
            )
        index = NoteSearch(Path(root))
        cold, warm = [], []
        for _ in range(11):
            start = time.perf_counter()
            rows = index.search('"release schedule"', rebuild=True)
            cold.append(time.perf_counter() - start)
            if len(rows) != 30:
                raise RuntimeError("Cold index returned unexpected results")
            start = time.perf_counter()
            rows = index.search('"release schedule"')
            warm.append(time.perf_counter() - start)
            if len(rows) != 30:
                raise RuntimeError("Warm index returned unexpected results")
    return {
        "cold_rebuild_and_query_ms": round(statistics.median(cold) * 1000, 3),
        "warm_query_and_file_check_ms": round(statistics.median(warm) * 1000, 3),
    }


if __name__ == "__main__":
    print(json.dumps(benchmark()))
