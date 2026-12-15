"""Local project, prompt, job search, and professional workspace records."""

from dataclasses import dataclass
from datetime import date
import json
from pathlib import Path

from .local_database import LocalDatabase


@dataclass(frozen=True)
class RecordType:
    label: str
    fields: tuple[str, ...]


RECORD_TYPES = {
    "snippets": RecordType("Code snippets", ("category", "language", "body")),
    "prompts": RecordType("Prompt library", ("category", "body")),
    "features": RecordType("Feature tracker", ("status", "priority", "blocker", "body")),
    "proposals": RecordType("Proposals and agreements", ("client", "kind", "body")),
    "portfolio": RecordType("Portfolio", ("category", "link", "body")),
    "applications": RecordType("Job applications", ("company", "position", "job_id", "link", "status", "deadline", "body")),
    "resumes": RecordType("Resumes", ("position", "template", "body")),
    "referrals": RecordType("Referrals", ("company", "contact", "status", "deadline", "body")),
    "interviews": RecordType("Interview preparation", ("category", "date", "status", "body")),
    "practice": RecordType("Coding practice", ("platform", "link", "difficulty", "status", "date", "body")),
    "meetings": RecordType("Meetings", ("date", "participants", "agenda", "decisions", "action_items", "body")),
    "journal": RecordType("Work journal", ("date", "accomplishments", "challenges", "body")),
    "knowledge": RecordType("Team knowledge", ("category", "body")),
    "reports": RecordType("Professional reports", ("period", "date", "template", "body")),
}
SCHEMA = ((
    "CREATE TABLE records (id INTEGER PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, fields TEXT NOT NULL, revision INTEGER NOT NULL DEFAULT 1, updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)",
    "CREATE INDEX records_kind ON records(kind, updated DESC)",
    "CREATE TABLE versions (id INTEGER NOT NULL REFERENCES records(id) ON DELETE CASCADE, revision INTEGER NOT NULL, title TEXT NOT NULL, fields TEXT NOT NULL, updated TEXT NOT NULL, PRIMARY KEY(id,revision))",
),)


class WorkspaceRecords:
    def __init__(self, root: Path):
        self.db = LocalDatabase(root / ".highhx-professional.sqlite3", SCHEMA)

    @staticmethod
    def row(row):
        item = dict(row)
        item["fields"] = json.loads(item["fields"])
        return item

    @staticmethod
    def validate(kind, payload):
        title = payload.get("title", "")
        fields = payload.get("fields", {})
        if not isinstance(title, str) or not 0 < len(title.strip()) <= 180 or "\0" in title:
            raise ValueError("Enter a title up to 180 characters.")
        if not isinstance(fields, dict) or fields.keys() - set(RECORD_TYPES[kind].fields):
            raise ValueError("Unsupported record fields.")
        for key, value in fields.items():
            if not isinstance(value, str) or "\0" in value or len(value) > (100_000 if key == "body" else 4000):
                raise ValueError("A record field exceeds its length limit.")
            if value and key in ("date", "deadline"):
                date.fromisoformat(value)
        return title.strip(), json.dumps(fields, ensure_ascii=False)

    def action(self, data):
        kind, action = data.get("kind"), data.get("action")
        if kind not in RECORD_TYPES:
            raise ValueError("Choose a workspace collection.")
        with self.db.transaction() as db:
            if action in ("list", "export"):
                query = str(data.get("query", "")).strip().casefold()[:200]
                db.create_function("fold", 1, str.casefold, deterministic=True)
                limit = 500 if action == "export" else 100
                offset = data.get("offset", 0)
                if type(offset) is not int or not 0 <= offset <= 100_000:
                    raise ValueError("Invalid collection page.")
                items = [self.row(row) for row in db.execute(
                    "SELECT * FROM records WHERE kind=? AND (instr(fold(title),?)>0 OR instr(fold(fields),?)>0 OR ?='') ORDER BY updated DESC,id DESC LIMIT ? OFFSET ?",
                    (kind, query, query, query, limit + 1, offset))]
                return {"items": items[:limit], "more": len(items) > limit}
            if action == "import":
                items = data.get("items")
                if not isinstance(items, list) or len(items) > 500:
                    raise ValueError("Import up to 500 records at once.")
                records = [self.validate(kind, row) for row in items]
                db.executemany("INSERT INTO records(kind,title,fields) VALUES (?,?,?)",
                               [(kind, title, fields) for title, fields in records])
                return {"count": len(records)}
            identifier = data.get("id")
            current = db.execute("SELECT * FROM records WHERE kind=? AND id=?", (kind, identifier)).fetchone()
            if action == "save":
                title, fields = self.validate(kind, data)
                if not identifier:
                    identifier = db.execute("INSERT INTO records(kind,title,fields) VALUES (?,?,?)",
                                            (kind, title, fields)).lastrowid
                else:
                    if not current or current["revision"] != data.get("revision"):
                        raise ValueError("This record changed. Reopen it before saving.")
                    db.execute("INSERT INTO versions SELECT id,revision,title,fields,updated FROM records WHERE id=?", (identifier,))
                    db.execute("UPDATE records SET title=?,fields=?,revision=revision+1,updated=CURRENT_TIMESTAMP WHERE id=?",
                               (title, fields, identifier))
                return self.row(db.execute("SELECT * FROM records WHERE id=?", (identifier,)).fetchone())
            if not current:
                raise ValueError("This record no longer exists.")
            if action == "history":
                return [self.row(row) for row in db.execute("SELECT * FROM versions WHERE id=? ORDER BY revision DESC", (identifier,))]
            if action == "delete" and data.get("confirmed") is True:
                db.execute("DELETE FROM records WHERE id=?", (identifier,))
                return {"ok": True}
        raise ValueError("Unknown record operation.")
