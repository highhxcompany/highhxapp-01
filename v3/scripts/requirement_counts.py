"""Count unique requirements, rejecting stale cross-references and duplicate IDs."""
from collections import Counter
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
MASTER = ROOT / "IMPLEMENTATION_CHECKLIST.md"
FILES = [ROOT / "COMMERCIAL_MODULES_CHECKLIST.md", ROOT / "docs/DEFERRED_REQUIREMENTS.md", ROOT / "docs/DELIVERY_REQUIREMENTS.md"]
ROW = re.compile(r"^\| ([A-Z]+-\d+) \| (.*?) \| (\w+) \| (.*?) \| (.*?) \|$", re.M)


def inventory():
    baseline = ROW.findall(MASTER.read_text())
    groups = [ROW.findall(path.read_text()) for path in FILES]
    known = {row[0] for row in baseline}
    if len(known) != len(baseline):
        raise ValueError("Repeated baseline ID")
    count = len(known)
    lines = []
    for path, rows in zip(FILES, groups):
        added = 0
        for key, _, status, parent, evidence in rows:
            if key in known or (parent != "—" and parent not in known):
                raise ValueError(f"Duplicate or unresolved reference {key} -> {parent}")
            if status not in {"EXISTING","IMPLEMENTED","PARTIAL","MISSING","BLOCKED","DEFERRED"}:
                raise ValueError(f"Invalid status for {key}")
            if status == "BLOCKED" and evidence == "—":
                raise ValueError(f"Missing blocker for {key}")
            known.add(key)
            added += parent == "—"
        count += added
        lines.append(f"- [{path.stem}]({path.relative_to(ROOT)}) · {len(rows)} rows, "
                     f"{len(rows)-added} mapped overlaps, {added} unique additions")
        lines.append("  · " + ", ".join(f"{n} {s}" for s,n in sorted(Counter(r[2] for r in rows).items())))
    return f"**{count} unique tracked requirements** including {len(baseline)} baseline entries.\n\n" + "\n".join(lines)


if __name__ == "__main__":
    totals = inventory()
    print(totals)
    MASTER.write_text(re.sub(r"<!-- totals -->.*?<!-- end totals -->",
                             f"<!-- totals -->\n{totals}\n<!-- end totals -->", MASTER.read_text(), flags=re.S))
