"""Bounded local audit events and request budgets."""

from dataclasses import dataclass
from hashlib import sha256
import os
from pathlib import Path
import re
from threading import Lock
from time import monotonic,time

from highhxapp.local_database import LocalDatabase

SENSITIVE=re.compile(r"(?i)\b(authorization|proxy-authorization|password|client_secret|access_token|refresh_token|api[_-]?key|token)\b(\s*[:=]\s*|\s+)(?:bearer\s+|basic\s+)?[^\s&,;]+")
URL=re.compile(r"(https?://[^\s?<>]+)\?[^\s<>]+")
GITHUB=re.compile(r"\b(?:gh[pousr]_[A-Za-z0-9]{16,}|github_pat_[A-Za-z0-9_]{16,})\b")
AUDITED={
    "/api/background_jobs", "/api/collaboration", "/api/package_registry", "/api/capture_workspace",
    "/api/development_project", "/api/debug_workspace", "/api/language_workspace", "/api/ssh_workspace",
    "/api/docker_workspace", "/api/notebooks", "/api/http_workspace", "/api/network_databases",
    "/api/sqlite_mutations", "/api/local_sync", "/api/portable_vault_import", "/api/vault_profiles",
    "/api/term_open", "/api/plugin_trust", "/api/git_publish", "/api/update_install",
    "/api/update_rollback", "/api/backup_restore",
}
BUDGETS={"room":180,"authentication":30,"workspace":180,"upload":40}


def redact(message, values=()):
    safe=GITHUB.sub("[redacted]",str(message))
    safe=URL.sub(r"\1?[redacted]",safe)
    safe=SENSITIVE.sub(lambda match:match[1]+match[2]+"[redacted]",safe)
    for value in values:
        if isinstance(value,str) and len(value)>10:safe=safe.replace(value,"[redacted]")
    return safe.replace("\r"," ").replace("\n"," ")[:500]


@dataclass
class Budget:
    started: float
    count: int


class RequestBudget:
    def __init__(self):
        self.lock=Lock()
        self.buckets={}

    def admit(self,identity,group):
        now=monotonic()
        data_key=(sha256(identity.encode()).hexdigest(),group)
        with self.lock:
            if len(self.buckets)>=1600:
                self.buckets={key:value for key,value in self.buckets.items() if now-value.started<60}
                if len(self.buckets)>=1600:return False
            counter=self.buckets.get(data_key)
            if not counter or now-counter.started>=60:
                counter=self.buckets[data_key]=Budget(now,0)
            counter.count+=1
            return counter.count<=BUDGETS[group]


class SecurityAudit:
    def __init__(self,root:Path):
        self.db=LocalDatabase(root/".highhx-audit.sqlite3",((
            "CREATE TABLE audit (id INTEGER PRIMARY KEY, time REAL NOT NULL, route TEXT NOT NULL, role TEXT NOT NULL, operation TEXT NOT NULL, status INTEGER NOT NULL)",
        ),))

    def log(self,route,role,operation,status):
        if route not in AUDITED and status!=403:return
        if not re.fullmatch(r"/api/[a-z0-9_]{1,60}",route):route="/restricted"
        if not isinstance(operation,str) or not re.fullmatch(r"[a-z0-9_-]{1,50}",operation):operation=""
        with self.db.transaction() as db:
            db.execute("INSERT INTO audit(time,route,role,operation,status) VALUES (?,?,?,?,?)",
                       (time(),route,role if role in ("owner","view","edit","unknown") else "unknown",operation,status))
            db.execute("DELETE FROM audit WHERE id < (SELECT MAX(id) FROM audit)-1000")

    def list(self):
        with self.db.transaction() as db:
            return [dict(row) for row in db.execute("SELECT * FROM audit ORDER BY id DESC LIMIT 300")]
