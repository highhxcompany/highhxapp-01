"""Measure actual workspace services in synthetic disposable vaults."""

from argparse import ArgumentParser
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
from statistics import median
import sys
from tempfile import TemporaryDirectory
from time import perf_counter, process_time
import tracemalloc

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from highhxapp.local_sync import LocalSync  # noqa: E402
from highhxapp.search import NoteSearch  # noqa: E402
from highhxapp.sheet_formula import FormulaEngine  # noqa: E402
from highhxapp.storage import write_atomic  # noqa: E402


def fixture_canvas(size):
    return {
        "nodes": [{"id": str(i), "type": "text", "text": f"Card {i}",
                   "x": i % 50 * 190, "y": i // 50 * 120, "width": 180, "height": 110}
                  for i in range(size)],
        "edges": [{"id": str(i), "fromNode": str(i - 1), "toNode": str(i)} for i in range(1, size)],
    }


def canvas_measure(repeat):
    from playwright.sync_api import sync_playwright

    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=["--single-process", "--disable-gpu"])
        page = browser.new_page()
        page.set_content('<canvas width="1200" height="760"></canvas>')
        for asset in ("canvas_model.js", "canvas_render.js"):
            page.add_script_tag(path=str(ROOT / "highhxapp" / "frontend" / asset))
        timings = page.evaluate("""({data, repeat}) => {
          const ctx = document.querySelector('canvas').getContext('2d');
          const model = new CanvasDocument(data);
          const painter = new CanvasPainter(() => {});
          const theme = {background:'#fff', panel:'#fff', text:'#222', grid:'#ddd', border:'#777', accent:'#fa0'};
          const titles = new Map();
          const samples = [];
          for (let i = 0; i <= repeat; ++i) {
            const start = performance.now();
            for (let frame = 0; frame < 12; ++frame) {
              const x = 190 * frame, y = 120 * frame;
              ctx.setTransform(1, 0, 0, 1, -x, -y);
              ctx.clearRect(x, y, 1200, 760);
              painter.paint(ctx, model, {x, y, width:1200, height:760}, theme, titles);
              ctx.getImageData(0, 0, 1, 1);
            }
            if (i) samples.push((performance.now() - start) / 12);
          }
          return samples;
        }""", {"data": fixture_canvas(2500), "repeat": repeat})
        browser.close()
    return round(median(timings), 3)


def measure(operation, repeat, *, record_memory=False):
    samples = []
    for _ in range(repeat):
        if record_memory:
            tracemalloc.start()
        wall, cpu = perf_counter(), process_time()
        operation()
        elapsed, used = perf_counter() - wall, process_time() - cpu
        alloc = tracemalloc.get_traced_memory()[1] if record_memory else 0
        if record_memory:
            tracemalloc.stop()
        samples.append((elapsed, used, alloc))
    summary = {"wall_ms": round(median(row[0] for row in samples) * 1000, 3),
               "cpu_ms": round(median(row[1] for row in samples) * 1000, 3)}
    if record_memory:
        summary["peak_python_mib"] = round(median(row[2] for row in samples) / 1048576, 3)
    return summary


def main():
    parser = ArgumentParser()
    parser.add_argument("--repeat", type=int, default=5)
    parser.add_argument("--canvas", action="store_true", help="also benchmark real Chromium Canvas2D")
    args = parser.parse_args()
    if args.repeat < 1:
        parser.error("--repeat must be positive")

    with TemporaryDirectory(prefix="highhx-scale-") as directory:
        fixture = Path(directory)
        vault, peer = fixture / "vault", fixture / "peer"
        for folder in (vault, peer):
            (folder / "Inbox").mkdir(parents=True)
        large = vault / "Inbox" / "large.md"
        large.write_text("# Large document\n" + "Notebook productivity.\n" * 100_000, encoding="utf-8")
        index = NoteSearch(vault)
        index.rebuild()

        cells = {}
        for i in range(1, 3001):
            cells.update({f"A{i}": {"input": str(i)}, f"B{i}": {"input": f"=ROUND(AVERAGE(A{i},A1),2)"}})
        workbook = {"sheets": [{"name": "Sheet1", "cells": cells}]}
        def calculate():
            values = FormulaEngine(workbook).values("Sheet1")
            if values["B3000"]["value"] != "1500.5":
                raise ValueError("Formula workload produced an unexpected total.")

        sync = LocalSync(vault)
        sync.action({"action": "configure", "folder": str(peer), "kinds": ["notes"]})
        for i in range(350):
            (vault / "Inbox" / f"fixture-{i}.md").write_text(f"# Topic {i}\nShared item")
        def sync_all():
            for path in (peer / "Inbox").glob("*.md"):
                path.unlink()
            other = LocalSync(vault)
            other.action({"action": "disconnect"})
            other.state.unlink()
            other.action({"action": "configure", "folder": str(peer), "kinds": ["notes"]})
            other.action({"action": "run"})
            if not (peer / "Inbox" / "fixture-349.md").is_file():
                raise ValueError("Sync did not copy the entire fixture.")

        index.rebuild()
        def mixed_operations():
            def operation(i):
                write_atomic(vault / "Inbox" / f"concurrent-{i}.md", f"concurrent note {i}")
                result = index.search(f'"concurrent note {i}"')
                if not result:
                    raise ValueError("A concurrent note was not indexed.")
            with ThreadPoolExecutor(max_workers=4) as pool:
                list(pool.map(operation, range(16)))

        results = {
            "read_2_2_mb_markdown": measure(lambda: large.read_text(encoding="utf-8"), args.repeat),
            "read_2_2_mb_markdown_allocations": measure(lambda: large.read_text(encoding="utf-8"), args.repeat, record_memory=True),
            "calculate_3000_formulas": measure(calculate, args.repeat),
            "full_copy_351_notes": measure(sync_all, args.repeat),
            "write_and_search_16_notes_4_workers": measure(mixed_operations, args.repeat),
        }
        if args.canvas:
            results["canvas_average_ms_per_frame_2500_cards"] = canvas_measure(args.repeat)
        print(json.dumps(results, indent=2))


if __name__ == "__main__":
    main()
