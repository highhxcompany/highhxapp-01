"""Cross-reference the implementation checklist with registered desktop workflows."""

from collections import Counter, defaultdict
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "highhxapp"
FRONTEND = PACKAGE / "frontend"
ROW = re.compile(r"^\| ([A-Z]+-\d+) \| (.*?) \| (\w+) \| .*? \| (.*?) \|$", re.M)
REFERENCE = re.compile(r"([A-Z]+)-(\d+)(?:[–-](\d+))?")
API = re.compile(r"""['"](/api/[\w-]+)['"]""")
INTERNAL_GROUPS = {"ARCH", "AUDIT", "TEST"}
INTERNAL_IDS = {
    "SEARCH-001", "SEARCH-016", "SEARCH-017", "SEARCH-020", "SEARCH-021",
    "SEARCH-022", "SEARCH-026", "PLATFORM-026",
    "BUILD-001", "BUILD-002", "BUILD-003", "BUILD-004", "BUILD-005",
    "BUILD-009", "BUILD-010", "BUILD-012", "BUILD-013",
}
PARTIAL_EVIDENCE = {
    "SEC-024": "User scripts run in opaque-origin workers. Direct host DOM integrations require porting.",
}
FOCUSED_EVIDENCE = {
    "NOTES-015": "Whole graph draws filtered notes and links across pages. The accessible list stays paginated.",
    "NOTES-044": "Note collections persist vault-scoped queries and open current FTS results. Chromium exercised creation and reload.",
    "UI-015": "The shared context menu exposes keyboard navigation and focus restoration.",
    "UI-026": "Settings search filters the existing settings sections. Chromium exercised a matching query.",
    "EXTRA-005": "The Log viewer lists project jobs and opens the existing live stream through the launchpad API.",
    "UI-010": "The shell exposes the keyboard-operable sidebar resize handle.",
    "UI-011": "The shell exposes a sidebar toggle.",
    "UI-016": "The shell palette opens through the header and Control/Command+Option+K.",
    "SEARCH-018": "Search index maintenance calls the owner rebuild endpoint.",
    "SEARCH-019": "Search index maintenance calls the owner integrity-check endpoint.",
}


def registered_requirements(features, known):
    mapping = defaultdict(list)
    for feature in features:
        for reference in feature["requirements"]:
            match = REFERENCE.fullmatch(reference)
            if not match:
                raise ValueError(f"Invalid reference {reference} on {feature['id']}")
            group, start, end = match.groups()
            for index in range(int(start), int(end or start) + 1):
                entry = f"{group}-{index:03}"
                if entry not in known:
                    raise ValueError(f"Unknown requirement {entry} on {feature['id']}")
                mapping[entry].append(feature)
    return mapping


def audit_row(requirement, status, mapping):
    group = requirement.split("-")[0]
    if status == "BLOCKED":
        return "Externally blocked"
    if requirement in PARTIAL_EVIDENCE:
        return "Partially implemented"
    if requirement in FOCUSED_EVIDENCE:
        return "Dedicated frontend control inspected"
    if group in INTERNAL_GROUPS or requirement in INTERNAL_IDS:
        return "Internal infrastructure"
    if group == "PLATFORM" and int(requirement.rsplit("-", 1)[1]) < 13:
        return "Internal platform interface"
    if group == "MAC":
        return "Native workflow, individual review open"
    if requirement in mapping:
        return "Registered workflow, individual review open"
    return "Individual source review open"


def route_inventory():
    frontend_files = sorted(path for path in FRONTEND.iterdir()
                            if path.suffix in {".js", ".html"} and path.name != "codemirror.js")
    backend = defaultdict(set)
    frontend = defaultdict(set)
    for files, routes in ((PACKAGE.rglob("*.py"), backend), (frontend_files, frontend)):
        for path in files:
            for route in API.findall(path.read_text()):
                routes[route].add(str(path.relative_to(ROOT)))
    return backend, frontend


def source_links(paths):
    return ", ".join(f"[{Path(path).name}](../{path})" for path in sorted(paths))


def generate():
    checklist = (ROOT / "IMPLEMENTATION_CHECKLIST.md").read_text()
    checklist += (ROOT / "COMMERCIAL_MODULES_CHECKLIST.md").read_text()
    checklist += (ROOT / "docs/DEFERRED_REQUIREMENTS.md").read_text()
    checklist += (ROOT / "docs/DELIVERY_REQUIREMENTS.md").read_text()
    rows = ROW.findall(checklist)
    ids = {key for key, *_ in rows}
    if len(ids) != len(rows):
        raise ValueError("Checklist has repeated requirement IDs")
    catalog = json.loads((FRONTEND / "feature_catalog.json").read_text())
    mapping = registered_requirements(catalog["features"], ids)
    commercial = {row[0] for row in ROW.findall((ROOT / "COMMERCIAL_MODULES_CHECKLIST.md").read_text())}
    missing = commercial.difference(mapping)
    if missing:
        raise ValueError("Commercial requirements missing registry destinations: " + ", ".join(sorted(missing)))
    counts = Counter(audit_row(key, status, mapping) for key, _, status, _ in rows)
    lines = [
        "# Frontend integration inventory", "",
        f"Cross-reference covers **{len(rows)} checklist rows including mapped overlaps**, **{len(catalog['features'])} "
        f"static tools**, and **{len(catalog['groups'])} categories**. "
        "The registry also imports the live toolbox catalogue at runtime.", "",
        f"All {len(commercial)} commercial rows have a destination in the registry.", "",
        "A registered destination indicates where to inspect the workflow. "
        "Individual controls, persistence, permissions and platform behavior still need review "
        "where the table says review is open. Checklist verification statuses are carried through separately.", "",
        "| Source classification | Count |", "| --- | ---: |",
        *(f"| {name} | {count} |" for name, count in sorted(counts.items())),
        "", "## Requirement cross-reference", "",
        "| ID | Capability | Checklist status | Frontend finding | Registered destination or source evidence |",
        "| --- | --- | --- | --- | --- |",
    ]
    for key, label, status, evidence in rows:
        finding = audit_row(key, status, mapping)
        destinations = ", ".join(
            f"{feature['name']} (`{feature['destination']['kind']}:{feature['destination']['value']}`)"
            for feature in mapping.get(key, [])
        )
        detail = (PARTIAL_EVIDENCE.get(key) or FOCUSED_EVIDENCE.get(key)
                  or (evidence if status == "BLOCKED" else destinations or evidence))
        lines.append(f"| {key} | {label} | {status} | {finding} | {detail} |")

    backend, frontend = route_inventory()
    lines.extend([
        "", "## API call sites", "",
        "The inventory compares literal paths in Python, JavaScript and HTML. "
        "Dynamic path construction, callbacks and native callers require source inspection.", "",
        "| Path | Python source | Frontend literal |", "| --- | --- | --- |",
    ])
    for route in sorted(backend):
        lines.append(f"| `{route}` | {source_links(backend[route])} | {source_links(frontend[route]) or '—'} |")
    lines.extend(["", "## Application source inventory", ""])
    for label, files in (
        ("Frontend", (path for path in FRONTEND.iterdir() if path.is_file())),
        ("Python", PACKAGE.rglob("*.py")),
        ("Native", (PACKAGE / "native").rglob("*.swift")),
    ):
        lines.extend([f"### {label}", ""])
        lines.extend(f"- [{path.relative_to(PACKAGE)}](../{path.relative_to(ROOT)})" for path in sorted(files))
        lines.append("")
    output = ROOT / "docs" / "FRONTEND_AUDIT.md"
    output.write_text("\n".join(lines))
    print(f"{len(rows)} entries, {len(mapping)} with registry references, {len(backend)} API paths")
    for name, count in sorted(counts.items()):
        print(f"{count:>3} {name}")


if __name__ == "__main__":
    generate()
