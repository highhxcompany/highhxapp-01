"""Local CRM records and pipeline with transactional imports."""

from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4
import json
import re

from .finance_store import finance_date, finance_text, parse_amount
from .local_database import LocalDatabase


# The workspace consumes these same field contracts for its forms.
RECORDS = {
    "company": {"name": "required", "website": "text", "address": "long", "industry": "text"},
    "contact": {"name": "required", "company": "company", "email": "text", "phone": "text", "role": "text"},
    "client": {"name": "required", "contact": "contact", "company": "company", "details": "long"},
    "deal": {"name": "required", "client": "client", "contact": "contact", "stage": "stage",
             "deal_type": "deal_type", "currency": "currency", "scale": "scale", "amount": "money",
             "close_date": "date", "details": "long"},
    "note": {"name": "required", "body": "long"},
    "communication": {"name": "required", "channel": "channel", "date": "required_date", "body": "long"},
    "followup": {"name": "required", "date": "required_date", "done": "check", "body": "long"},
    "task": {"name": "required", "date": "date", "done": "check", "body": "long"},
    "document": {"name": "required", "file": "attachment"},
    "association": {"name": "required", "project": "project", "invoice": "invoice"},
    "stage": {"name": "required", "outcome": "outcome", "order": "order"},
}
RELATED = {"note", "communication", "followup", "task", "document", "association"}
OWNERS = {"company", "contact", "client", "deal"}
REFS = {"company", "client", "contact", "stage"}
OPTIONS = {
    "deal_type": ["lead", "deal"], "outcome": ["open", "won", "lost"],
    "channel": ["call", "email", "meeting", "message", "other"],
}
DEFAULT_STAGES = (("New", "open"), ("Qualified", "open"), ("Proposal", "open"),
                  ("Won", "won"), ("Lost", "lost"))
SCHEMA = (
    """CREATE TABLE records (
        id TEXT PRIMARY KEY, kind TEXT NOT NULL,
        owner TEXT REFERENCES records(id) ON DELETE CASCADE,
        value TEXT NOT NULL, revision INTEGER NOT NULL, updated TEXT NOT NULL)""",
    "CREATE INDEX crm_types ON records(kind,owner)",
    "CREATE TABLE crm_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL)",
)


def _now():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


def _key(value):
    if not isinstance(value, str) or not re.fullmatch(r"[a-f0-9]{32}", value):
        raise ValueError("Invalid CRM identifier.")
    return value


class CRMStore:
    def __init__(self, root: Path):
        self.root = root
        self.database = LocalDatabase(root / ".highhx-crm.sqlite3", (SCHEMA,))

    def _initialize(self, connection):
        found = connection.execute("SELECT value FROM crm_settings WHERE key='workspace'").fetchone()
        if found:
            return found[0]
        workspace = uuid4().hex
        connection.execute("INSERT INTO crm_settings VALUES('workspace',?)", (workspace,))
        for number, (name, outcome) in enumerate(DEFAULT_STAGES, start=1):
            connection.execute("INSERT INTO records VALUES(?,'stage',NULL,?,1,?)",
                (uuid4().hex, json.dumps({"name":name,"outcome":outcome,"order":number*10}), _now()))
        return workspace

    @staticmethod
    def _unpack(row):
        return {"id":row["id"], "kind":row["kind"], "owner":row["owner"], "revision":row["revision"],
                "updated":row["updated"], **json.loads(row["value"])}

    def _record(self, connection, identifier, expected=None):
        row = connection.execute("SELECT * FROM records WHERE id=?", (_key(identifier),)).fetchone()
        if not row or expected and row["kind"] != expected:
            raise ValueError("The related CRM record no longer exists.")
        return self._unpack(row)

    def external(self):
        outputs = {}
        for name, filename, table, label in (
            ("project",".highhx-projects.sqlite3","projects","name"),
            ("invoice",".highhx-finance.sqlite3","invoices","number"),
        ):
            path = self.root / filename
            outputs[name] = []
            if not path.is_file() or path.is_symlink():
                continue
            from contextlib import closing
            import sqlite3
            with closing(sqlite3.connect(path.resolve().as_uri() + "?mode=ro",uri=True)) as conn:
                if not conn.execute("SELECT 1 FROM sqlite_schema WHERE type='table' AND name=?", (table,)).fetchone():
                    continue
                outputs[name] = [{"id":key,"name":value} for key,value in
                                 conn.execute(f"SELECT id,{label} FROM {table} ORDER BY id DESC LIMIT 1500")]
        return outputs

    def _fields(self, connection, kind, payload, external, *, portable=False):
        if kind not in RECORDS or not isinstance(payload,dict):
            raise ValueError("Choose a supported CRM record type.")
        values = {}
        for name, datatype in RECORDS[kind].items():
            default = {"deal_type":"lead","outcome":"open","channel":"other","scale":2,"order":100}.get(datatype,"")
            value = payload.get(name,default)
            if datatype in REFS:
                if value:
                    self._record(connection,value,datatype)
                elif datatype == "stage":
                    raise ValueError("Choose a pipeline stage.")
                value = value or ""
            elif datatype in ("project","invoice"):
                if value and not portable and not any(row["id"] == value for row in external[datatype]):
                    raise ValueError("Choose an existing " + datatype + ".")
                if value and (type(value) is not int or not 0 < value < 2**53):
                    raise ValueError("Invalid external association.")
                value = value or None
            elif datatype in OPTIONS:
                if value not in OPTIONS[datatype]:
                    raise ValueError("Invalid " + name + " option.")
            elif datatype in ("order","scale"):
                if type(value) is not int or not 0 <= value <= (3 if datatype=="scale" else 10000):
                    raise ValueError("Invalid " + name + " value.")
            elif datatype in ("date","required_date"):
                value = finance_date(value,datatype=="date")
            elif datatype == "check":
                value = value is True
            elif datatype == "currency":
                value = finance_text(value,3,require=True).upper()
                if not re.fullmatch(r"[A-Z]{3}",value):
                    raise ValueError("Use a three-letter currency code.")
            elif datatype == "money":
                scale = values["scale"]
                value = parse_amount(value or "0",scale,signed=True)
                if value < 0:
                    raise ValueError("Deal value must be nonnegative.")
                value = str(value)
            elif datatype == "attachment":
                value = finance_text(value,140,require=True)
                asset = self.root / "_assets" / value
                if value.startswith(".") or "/" in value or "\\" in value:
                    raise ValueError("Choose a vault attachment.")
                if not portable and (asset.is_symlink() or asset.parent.is_symlink() or not asset.is_file()):
                    raise ValueError("This attachment is unavailable.")
            else:
                value = finance_text(value,10000 if datatype=="long" else 250,require=datatype=="required")
            values[name] = value
        if kind=="association" and not (values["project"] or values["invoice"]) and not portable:
            raise ValueError("Choose a project or an invoice to link.")
        return values

    def _save(self, connection, data, external):
        kind, identifier, owner = data.get("kind"),data.get("id"),data.get("owner")
        if not isinstance(kind,str) or kind not in RECORDS:
            raise ValueError("Choose a valid CRM record type.")
        if identifier is not None:
            prior = self._record(connection,identifier,kind)
            if prior["revision"] != data.get("revision"):
                raise ValueError("This record changed. Refresh CRM before editing.")
            owner = prior["owner"]
        if kind in RELATED:
            if self._record(connection,owner)["kind"] not in OWNERS:
                raise ValueError("Choose a client, contact, company, or deal.")
        else:
            owner = None
        values = self._fields(connection,kind,data.get("fields"),external)
        serialized = json.dumps(values,ensure_ascii=False)
        if identifier is None:
            identifier = uuid4().hex
            connection.execute("INSERT INTO records VALUES(?,?,?,?,1,?)",(identifier,kind,owner,serialized,_now()))
        else:
            connection.execute("UPDATE records SET value=?,revision=revision+1,updated=? WHERE id=?",
                               (serialized,_now(),identifier))
        return {"id":identifier}

    def _delete(self,connection,key):
        row = self._record(connection,key)
        if row["kind"] in REFS:
            for relationship in connection.execute("SELECT kind,value FROM records WHERE id!=?",(key,)):
                values = json.loads(relationship["value"])
                if any(RECORDS[relationship["kind"]].get(field)==row["kind"] and value==key
                       for field,value in values.items()):
                    raise ValueError("Move or remove linked records before deleting this item.")
        if row["kind"]=="stage" and connection.execute("SELECT count(*) FROM records WHERE kind='stage'").fetchone()[0]<2:
            raise ValueError("Keep at least one pipeline stage.")
        connection.execute("DELETE FROM records WHERE id=?",(key,))
        return {"ok":True}

    @staticmethod
    def _decimal(value,scale):
        digits = str(value).zfill(scale+1)
        return digits[:-scale]+"."+digits[-scale:] if scale else digits

    def _import(self,connection,document,workspace):
        if not isinstance(document,dict) or document.get("format")!="highhx-crm":
            raise ValueError("Choose a HIGHHXAPP CRM export.")
        source = document.get("records")
        if not isinstance(source,list) or len(source)>12000:
            raise ValueError("CRM imports are limited to 12,000 records.")
        lookup = {}
        for row in source:
            if not isinstance(row,dict) or not isinstance(row.get("kind"),str) or row["kind"] not in RECORDS:
                raise ValueError("The export includes an invalid record.")
            key = _key(row.get("id"))
            if key in lookup:
                raise ValueError("The export contains duplicate identifiers.")
            lookup[key] = uuid4().hex
        for row in source:
            kind, owner = row["kind"], row.get("owner")
            if kind in RELATED and owner not in lookup:
                raise ValueError("An imported record has no associated owner.")
            if owner is None:
                connection.execute("INSERT INTO records VALUES(?,?,NULL,'{}',1,?)",
                                   (lookup[row["id"]],kind,_now()))
        for row in source:
            kind, owner = row["kind"], row.get("owner")
            fields = {**row}
            if kind in RELATED:
                if owner not in lookup or self._record(connection,lookup[owner])["kind"] not in OWNERS:
                    raise ValueError("An imported owner is invalid.")
                connection.execute("INSERT INTO records VALUES(?,?,?,'{}',1,?)",
                                   (lookup[row["id"]],kind,lookup[owner],_now()))
            for field,datatype in RECORDS[kind].items():
                value = fields.get(field)
                if datatype in REFS and value:
                    if value not in lookup:
                        raise ValueError("The export is missing a linked CRM record.")
                    fields[field] = lookup[value]
                if datatype in ("project","invoice") and document.get("workspace")!=workspace:
                    fields[field] = None
                if datatype=="money":
                    scale = fields.get("scale",2)
                    if type(scale) is not int or not 0<=scale<=3:
                        raise ValueError("Invalid currency scale in export.")
                    fields[field] = self._decimal(fields.get(field,"0"),scale)
            values = self._fields(connection,kind,fields,{},portable=True)
            connection.execute("UPDATE records SET value=? WHERE id=?",
                               (json.dumps(values,ensure_ascii=False),lookup[row["id"]]))
        return {"imported":len(source),"externalLinksOmitted":document.get("workspace")!=workspace}

    def action(self,data):
        action = data.get("action")
        external = self.external() if action in ("list","save") else {}
        with self.database.transaction() as connection:
            workspace = self._initialize(connection)
            if action in ("list","export"):
                rows = [self._unpack(row) for row in connection.execute("SELECT * FROM records ORDER BY updated DESC,id")]
                if action == "export":
                    return {"format":"highhx-crm","version":1,"records":rows,"workspace":workspace}
                return {"records":rows,"schema":RECORDS,"related":sorted(RELATED),"options":OPTIONS,"external":external}
            if action == "save":
                return self._save(connection,data,external)
            if action == "delete":
                return self._delete(connection,data.get("id"))
            if action == "import":
                return self._import(connection,data.get("document"),workspace)
            raise ValueError("Unknown CRM action.")

    def asset_names(self):
        if not self.database.path.is_file():
            return set()
        with self.database.transaction() as connection:
            return {json.loads(row[0])["file"] for row in
                    connection.execute("SELECT value FROM records WHERE kind='document'")}

    def followups(self, today):
        if not self.database.path.is_file():
            return []
        with self.database.transaction() as connection:
            rows = [self._unpack(row) for row in connection.execute("SELECT * FROM records WHERE kind='followup'")]
            return [row for row in rows if not row["done"] and row["date"]<=today]
