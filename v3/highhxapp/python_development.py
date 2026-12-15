"""Run real Python tests, coverage, and local profiling in a subprocess."""

import cProfile
import dis
import io
import json
from pathlib import Path
import pstats
import runpy
import sys
import traceback
import tracemalloc
import types
import unittest


def emit(kind, data):
    print("HIGHHX_RESULT " + json.dumps({"kind": kind, **data}, ensure_ascii=True), flush=True)


def source_info(function):
    code = getattr(function, "__code__", None)
    return (code.co_filename, code.co_firstlineno) if code else (None, None)


def unittest_entries(suite):
    for test in suite:
        if isinstance(test, unittest.TestSuite):
            yield from unittest_entries(test)
        else:
            file, line = source_info(getattr(test, getattr(test, "_testMethodName", ""), None))
            yield {"id": test.id(), "name": test.id(), "path": file, "line": line}


class UnitResults(unittest.TextTestResult):
    def addFailure(self, test, err):
        super().addFailure(test, err)
        self.location(test, err)

    def addError(self, test, err):
        super().addError(test, err)
        self.location(test, err)

    @staticmethod
    def location(test, err):
        emitted = traceback.extract_tb(err[2])
        current = Path.cwd()
        for frame in reversed(emitted):
            if Path(frame.filename).is_relative_to(current):
                emit("failure", {"name": test.id(), "path": frame.filename, "line": frame.lineno, "message": str(err[1])[:1000]})
                return


def run_unit(action, directory, target):
    loader = unittest.defaultTestLoader
    suite = loader.discover(directory)
    if action == "run-one":
        def contained(current):
            for child in current:
                if isinstance(child, unittest.TestSuite):
                    yield from contained(child)
                else:
                    yield child
        selection = [test for test in contained(suite) if test.id() == target["id"]]
        if len(selection) != 1:
            raise ValueError("The selected test changed. Discover tests again.")
        suite = unittest.TestSuite(selection)
    if loader.errors:
        raise ValueError("\n".join(loader.errors))
    if action == "discover":
        for entry in unittest_entries(suite):
            emit("test", entry)
        return 0
    result = unittest.TextTestRunner(verbosity=2, resultclass=UnitResults).run(suite)
    return 0 if result.wasSuccessful() else 1


def run_pytest(action, directory, target):
    try:
        import pytest
    except ModuleNotFoundError as exc:
        raise ValueError("Install pytest in the selected project interpreter.") from exc

    class Reporter:
        def pytest_collection_finish(self, session):
            if action == "discover":
                for item in session.items:
                    source, line, label = item.location
                    emit("test", {"id": item.nodeid, "name": label, "path": str(Path(source).resolve()), "line": line + 1})

        def pytest_runtest_logreport(self, report):
            if report.failed:
                location = report.longrepr.reprcrash if getattr(report.longrepr, "reprcrash", None) else None
                emit("failure", {"name": report.nodeid, "path": location.path if location else str(Path(report.location[0]).resolve()),
                                 "line": location.lineno if location else report.location[1] + 1,
                                 "message": str(report.longrepr)[:1500]})

    args = ["-q", "--collect-only", directory] if action == "discover" else ["-v", target["id"] if action == "run-one" else directory]
    return int(pytest.main(args, plugins=[Reporter()]))


def active_lines(code):
    lines = {line for _, line in dis.findlinestarts(code) if line > 0}
    for child in code.co_consts:
        if isinstance(child, types.CodeType):
            lines.update(active_lines(child))
    return lines


def coverage(run):
    root = Path.cwd().resolve()
    measured = {}

    def local(frame, event, _):
        if event == "line":
            measured[frame.f_code.co_filename].add(frame.f_lineno)
        return local

    def trace(frame, event, _):
        if event != "call":
            return None
        name = frame.f_code.co_filename
        if not name.startswith(str(root) + "/") or not name.endswith(".py"):
            return None
        p = Path(name)
        if any(part in (".venv", "venv", "site-packages") for part in p.relative_to(root).parts):
            return None
        measured.setdefault(name, set())
        return local

    sys.settrace(trace)
    try:
        return run()
    finally:
        sys.settrace(None)
        for name, hit in sorted(measured.items())[:300]:
            path = Path(name)
            try:
                if path.stat().st_size > 2 * 1024 * 1024:
                    continue
                lines = active_lines(compile(path.read_bytes(), str(path), "exec"))
            except (OSError, SyntaxError):
                continue
            lines_hit = lines & hit
            emit("coverage", {"path": name, "executed": len(lines_hit), "statements": len(lines),
                              "missing": sorted(lines - lines_hit)[:1000]})


def profile(action, script, argv):
    sys.argv = [script, *argv]
    cpu = cProfile.Profile() if action == "cpu" else None
    if cpu:
        cpu.enable()
    else:
        tracemalloc.start(12)
    try:
        runpy.run_path(script, run_name="__main__")
    finally:
        if cpu:
            cpu.disable()
            data = io.StringIO()
            pstats.Stats(cpu, stream=data).strip_dirs().sort_stats("cumulative").print_stats(40)
            print(data.getvalue())
        else:
            current, peak = tracemalloc.get_traced_memory()
            print(f"Traced Python allocations: {current:,} bytes current; {peak:,} bytes peak.")
            for item in tracemalloc.take_snapshot().statistics("lineno")[:40]:
                print(item)
            tracemalloc.stop()
    return 0


def main():
    root = str(Path.cwd())
    sys.path.insert(0, root)
    operation, data = sys.argv[1], json.loads(sys.argv[2])
    if operation in ("cpu", "memory"):
        return profile(operation, data["path"], data["args"])
    method = run_pytest if data["runner"] == "pytest" else run_unit
    if operation == "coverage":
        return coverage(lambda: method("run-all", data["directory"], {}))
    return method(operation, data["directory"], data.get("target", {}))


if __name__ == "__main__":
    sys.exit(main())
