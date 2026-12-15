#!/usr/bin/env python3
"""
highhxapp - a fast, private notes app for Mac.

Run:   python3 app.py          (first time builds ~/Applications/highhxapp.app and opens it)
Other: python3 app.py --doctor     check what's wrong
       python3 app.py --rebuild    force a rebuild
       python3 app.py --browser    run without the native app

Notes are plain .md files in real folders inside ~/Notes. Attachments live in ~/Notes/_assets.
"""
import sqlite3
import base64, hashlib, io, json, mimetypes, os, re, secrets, shutil, socket, subprocess, sys, tempfile, threading, time, webbrowser, zipfile
from datetime import datetime, timedelta
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse, parse_qs, unquote

from .storage import (
    APP_PORT,
    NOTE_WRITES,
    ASSETS,
    CONFIG,
    HIST,
    MAX_UPLOAD,
    PORT,
    ROOT,
    TRASH,
    TRASH_DAYS,
    clean_name,
    create_vault_folder,
    rename_vault_folder,
    vault_notes,
    hist_key,
    hist_move,
    join_meta,
    kind_of,
    note_folder,
    note_path,
    pins_edit,
    pins_load,
    pins_save,
    rel,
    safe,
    schema_edit,
    schema_load,
    snapshot,
    split_meta,
    sweep_empty,
    trash_expire,
    trash_item,
    trash_list,
    trash_purge,
    trash_restore,
    tree,
    unique,
    valid_pins,
    write_atomic,
)
from .http_workspace import HttpWorkspace
from .notebook_workspace import NotebookWorkspace
from .sqlite_mutations import SQLiteMutations
from .docker_workspace import DockerWorkspace
from .network_activity import activity
from .transfers import Transfers
from .ssh_workspace import SSHWorkspace
from .credentials import platform_credentials
from .integration_secrets import IntegrationSecrets
from .network_databases import NetworkDatabaseWorkspace
from .lsp_workspace import LanguageWorkspace
from .debug_workspace import DebugWorkspace
from .development_project import DevelopmentProject
from .mac_capture import CaptureProvider, MacCapture
from .share_inbox import ShareInbox
from .package_registry import PackageRegistry
from .collaboration_store import CollaborationStore
from .collaboration_http import CollaborationListener
from .vault_watcher import VaultWatcher
from .vault_backup import VaultBackup
from .local_database import LocalDatabase
from .note_link_updates import update_vault_links
from .markdown_metadata import split_yaml
from .portable_vault import PortableVault
from .vault_profiles import VaultProfiles
from .synced_blocks import block_action
from .background_jobs import BackgroundJobs
from .disk_inventory import scan_disk, cleanup_locations, review_item
from .cleaner import Cleaner, cleanup_root, scan_root
from .system_monitor import snapshot as system_snapshot, widget_readings
from .release_update import SignedRelease, extract_bundle, swap_app
from .workspace_records import WorkspaceRecords, RECORD_TYPES
from .professional_services import ProfessionalServices
from .project_changes import ProjectChanges
from .project_preview import inspect_local_html
from .project_launchpad import ProjectLaunchpad
from .mock_workspace import MockWorkspace
from .owner_api import OwnerAPI, RequestContext, Route, unary, validate_json
from .desktop_platform import DESKTOP
from .launcher import Launcher
from .macro_actions import MacroActions
from .organizer import Organizer
from .clipboard_sync import exchange as clipboard_exchange
from .application_lifecycle import Lifecycle, Cleanup
from .owner_sessions import OwnerSessions
from .note_repository import MarkdownRepository, LocalNoteFiles
from .security_events import SecurityAudit, RequestBudget, AUDITED, redact

from .spreadsheet_reader import (
    read_sheet,
)
from .code_runner import (
    run_code,
    run_langs,
)
from .conversion import (
    CONV_OUT,
    conv_source,
    conv_stage,
    conv_targets,
    convert_file,
    convert_images_to_pdf,
)
from .file_tools import (
    pack_install,
    pack_status,
    tool_run,
    tools_meta,
)
from .text_extraction import (
    extract_text,
)
from .periodic_notes import PeriodicNotes
from .search import NoteSearch
from .canvas_store import CanvasStore
from .project_store import ProjectStore
from .productivity_store import ProductivityStore
from .finance_store import FinanceStore, finance_json
from .local_sync import LocalSync
from .invoice_store import InvoiceStore
from .crm_store import CRMStore
from .book_store import BookStore
from .book_publish import BookPublisher
from .book_docx import WordBook, markdown_docx
from .diagram_service import PlantUML
from .git_workspace import GitWorkspace, status_records
from .github_workspace import GitHubWorkspace, github_repository
from .workbook_store import WorkbookStore
from .workbook_xlsx import export_csv, export_xlsx
from .sqlite_backup import APPLICATION_DATABASES, archive_sqlite, is_database_sidecar
from .sqlite_explorer import SQLiteExplorer, SQLiteQuerySessions
from .resources import asset, build_id, workspace_page, LAZY_WORKSPACES

BUILD = build_id()
SQLITE_QUERIES = SQLiteQuerySessions()
VERSION = json.loads(asset("resources/release.json"))["version"]
REPO = ""         # "owner/name" on GitHub; enables update checks and the Report-a-problem link
SITE = ""
SUPPORT_EMAIL = ""   # where "Report a problem" emails go if there is no feedback address
FEEDBACK_URL = ""     # https address that receives reports and (opt-in) usage counts
DONATE_URL = ""         # shows a Support button when set
BUNDLE_ID = "com.highhx.app"  # reverse-DNS id of the Mac app. Changing it later makes macOS ask users for permissions again.

# ───────────────────────── http server ─────────────────────────
import hmac as _hmac
TOKEN = os.environ.get("JOT_TOKEN") or secrets.token_urlsafe(24)
_CLIPKEY_F = ROOT / ".jot-clipkey"


def clip_key():
    try:
        k = _CLIPKEY_F.read_text().strip()
        if len(k) >= 20:
            return k
    except OSError:
        pass
    k = secrets.token_urlsafe(24)
    try:
        _CLIPKEY_F.write_text(k)
        os.chmod(_CLIPKEY_F, 0o600)
    except OSError:
        pass
    return k


HTTP_WORKSPACE = HttpWorkspace(ROOT)
NOTEBOOK_WORKSPACE = NotebookWorkspace(ROOT)
NETWORK_DATABASES = NetworkDatabaseWorkspace(ROOT)
LANGUAGE_WORKSPACE = LanguageWorkspace()
DEBUG_WORKSPACE = DebugWorkspace()
DEVELOPMENT_PROJECT = DevelopmentProject(ROOT)
MAC_CAPTURE: CaptureProvider = MacCapture()
SHARE_INBOX = ShareInbox()
PACKAGE_REGISTRY = PackageRegistry(ROOT, VERSION)
COLLABORATION = CollaborationStore(ROOT)
COLLABORATION_LISTENER = CollaborationListener(COLLABORATION)
VAULT_PROFILES = VaultProfiles(ROOT)


def _update_note_links(changes):
    try:
        return update_vault_links(ROOT, vault_notes, changes, write_atomic)
    except (OSError, ValueError) as error:
        diag_log("rename links", error)
        return [{"error": str(error)}]


SECURITY_AUDIT = SecurityAudit(ROOT)
REQUEST_BUDGET = RequestBudget()
OWNER_SESSIONS = OwnerSessions()
NOTES = MarkdownRepository(LocalNoteFiles())

WORKSPACE_RECORDS = WorkspaceRecords(ROOT)
PROFESSIONAL_SERVICES = ProfessionalServices(ROOT)
PROJECT_CHANGES = ProjectChanges(ROOT)
LAUNCHPAD = ProjectLaunchpad(ROOT, DEVELOPMENT_PROJECT)
MOCK_WORKSPACE = MockWorkspace(ROOT)


def _new_records(data):
    if data.get("action") == "types":
        return {name: {"label": spec.label, "fields": spec.fields} for name, spec in RECORD_TYPES.items()}
    return WORKSPACE_RECORDS.action(data)


def _launchpad(data):
    if data.get("action") == "inspect_html":
        service = getattr(COLLABORATION_LISTENER, "server", None)
        reserved = {APP_PORT_BOX["port"], APP_PORT_BOX["port"] + 1, getattr(service, "server_port", 0)}
        return inspect_local_html(data["url"], reserved)
    root = _ide_ok(data["root"])
    if not root.is_dir():
        raise ValueError("Choose an existing project folder.")
    return LAUNCHPAD.action(root, _tool_env(), data, terminal=lambda argv, env: _open_terminal(str(root), data, argv, env))


def _portal_files(names):
    if not isinstance(names, list) or len(names) > 10:
        raise ValueError("Share at most ten deliverables per room.")
    result = []
    for name in names:
        path = Path(name)
        if path.is_absolute() or not path.parts or any(part.startswith(".") for part in path.parts):
            raise ValueError("Choose a visible vault-relative deliverable.")
        target = ROOT.resolve() / path
        if target.resolve() != target or not target.is_file() or target.suffix.lower() not in {
                ".pdf", ".md", ".txt", ".csv", ".png", ".jpg", ".jpeg", ".webp", ".docx", ".xlsx", ".zip"}:
            raise ValueError("Choose a regular supported document or image inside the vault.")
        with target.open("rb") as file:
            content = file.read(3 * 1024 * 1024 + 1)
        if len(content) > 3 * 1024 * 1024:
            raise ValueError("A deliverable must be 3 MiB or smaller.")
        result.append((target.name, content))
    return result


def _professional(data):
    action = data.get("action")
    if action in ("projects", "invoice_list", "accounts"):
        if action == "projects":
            return PROFESSIONAL_SERVICES.projects.action({"action": "list"})
        if action == "accounts":
            return FinanceStore(ROOT).action({"action": "catalog"})["accounts"]
        return PROFESSIONAL_SERVICES.invoices.action({"action": "list"})
    if action == "payment":
        return PROFESSIONAL_SERVICES.invoices.action({**data, "action": "pay"})
    if action == "publish":
        if not COLLABORATION_LISTENER.origin:
            raise ValueError("Configure the HTTPS collaboration listener before publishing.")
        room = COLLABORATION.action({"action": "create", "title": data["title"], "body": data["body"],
                                     "attachments": _portal_files(data.get("paths", []))}, True)
        invite = COLLABORATION.action({"action": "invite", "room": room["id"], "role": "viewer"}, True)
        return {"url": COLLABORATION_LISTENER.origin + "/#" + invite["invitation"], "room": room["id"]}
    if action == "portal":
        state = PROFESSIONAL_SERVICES.projects.action({"action": "load", "project": data["project"]})
        tasks = state["tasks"]
        completed = sum(row["status"] == "done" for row in tasks)
        milestones = [f"- {row['name']} · {row.get('due') or 'Date pending'}" for row in state["milestones"]]
        return {"body": f"## Progress\n\n{completed} of {len(tasks)} tasks complete.\n\n## Milestones\n\n" + "\n".join(milestones)}
    return PROFESSIONAL_SERVICES.action(data)


def _room_action(data):
    if data.get("action") == "transport":
        return {"origin": COLLABORATION_LISTENER.origin, "error": COLLABORATION_LISTENER.failure,
                "mobile": bool(getattr(COLLABORATION_LISTENER.server, "mobile", None))}
    return COLLABORATION.action(data, True)


def _ssh_action(data):
    workspace = SSHWorkspace(ROOT, _tool_env())
    action = data.get("action")
    if action in ("list", "save", "remove"):
        return workspace.profiles(action, data)
    profile = workspace.profiles("get", data)
    if action == "terminal":
        return _open_terminal(str(ROOT), data, workspace.argv(profile, interactive=True))
    return workspace.action(action, data, profile)


def _docker_action(data):
    docker = DockerWorkspace(_tool_env())
    if data.get("action") == "terminal":
        return _open_terminal(str(ROOT), data, docker.terminal(data["id"]))
    directory = _ide_ok(data["root"]) if data.get("action") == "compose" else None
    return docker.action(data, directory)


def _project_route(workspace):
    return unary(lambda data: workspace.action(_ide_ok(data["root"]), _tool_env(), data))


def _import_portable(data):
    try:
        return PortableVault(ROOT).import_archive(data["folder"], data["base64"])
    except zipfile.BadZipFile:
        raise ValueError("Invalid portable vault ZIP archive.") from None


TRANSFERS = Transfers()
LAUNCHER = Launcher()
MACRO_ACTIONS = MacroActions(lambda path: _ide_ok(path))
OWNER_API = OwnerAPI({
    "/api/clipboard_sync": unary(lambda data: clipboard_exchange(data, _ide_ok)),
    "/api/organizer": unary(lambda data: ORGANIZER.action(data)),
    "/api/macro_actions": unary(MACRO_ACTIONS.action),
    "/api/launcher": unary(LAUNCHER.action),
    "/api/workspace_records": unary(_new_records),
    "/api/professional_workspace": unary(_professional),
    "/api/project_changes": unary(lambda data: PROJECT_CHANGES.action(_ide_ok(data["root"]), data)),
    "/api/project_launchpad": unary(_launchpad),
    "/api/mock_workspace": unary(MOCK_WORKSPACE.action),

    "/api/background_jobs": unary(lambda data: BACKGROUND.action(data)),
    "/api/menu_readings": unary(widget_readings),
    "/api/system_monitor": unary(lambda data: system_snapshot(ROOT, data.get("sensors", True))),
    "/api/desktop_apps": unary(lambda data: DESKTOP.applications(data)),
    "/api/cleaner": unary(lambda data: CLEANER.action(data)),
    "/api/disk_locations": unary(lambda data: cleanup_locations()),
    "/api/disk_trash": unary(lambda data: _disk_action(data, trash=True)),
    "/api/disk_reveal": unary(lambda data: _disk_action(data)),
    "/api/synced_block": unary(block_action),
    "/api/vault_profiles": unary(VAULT_PROFILES.action),
    "/api/portable_vault_import": unary(_import_portable),
    "/api/collaboration": unary(_room_action),
    "/api/package_registry": unary(PACKAGE_REGISTRY.action),
    "/api/capture_workspace": unary(MAC_CAPTURE.action),
    "/api/development_project": _project_route(DEVELOPMENT_PROJECT),
    "/api/debug_workspace": _project_route(DEBUG_WORKSPACE),
    "/api/language_workspace": _project_route(LANGUAGE_WORKSPACE),
    "/api/markdown_docx": unary(lambda data: markdown_docx(ROOT,data)),
    "/api/network_activity": unary(lambda data: activity(data,_tool_env())),
    "/api/transfers": unary(lambda data: TRANSFERS.action(ROOT,_ide_ok,data)),
    "/api/ssh_workspace": unary(_ssh_action),
    "/api/docker_workspace": unary(_docker_action),
    "/api/notebooks": unary(NOTEBOOK_WORKSPACE.action),
    "/api/http_workspace": Route(lambda data, context: HTTP_WORKSPACE.action(context.session, data)),
    "/api/network_databases": unary(NETWORK_DATABASES.action),
    "/api/sqlite_mutations": unary(lambda data: SQLiteMutations(ROOT).action(data)),
    "/api/security_audit": unary(lambda data: {"events": SECURITY_AUDIT.list()}),
})


def _audit(route, role, data, status):
    try:
        SECURITY_AUDIT.log(route, role, data.get("action", "") if isinstance(data, dict) else "", status)
    except (OSError, sqlite3.Error, ValueError) as error:
        diag_log("security audit", error)


REMS = ROOT / ".jot-reminders.json"
_DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"]
REM_RE = re.compile(
    r"@(today|tomorrow|tmrw|mon|tue|wed|thu|fri|sat|sun|\d{4}-\d{2}-\d{2}|in\s+\d+\s*(?:minutes?|mins?|m|hours?|hrs?|h|days?|d))\b"
    r"(?:\s+(\d{1,2}(?::\d{2})?\s*(?:am|pm)|\d{1,2}:\d{2}))?", re.I)
TODO_OPEN = re.compile(r"^\s*- \[ \] (.*)$")
_rem_lock = threading.Lock()
_rem_cache = {}

def reject_json_constant(value):
    raise ValueError(f"Unsupported JSON number: {value}.")


class H(BaseHTTPRequestHandler):
    auth_req = True

    def log_message(self, *a):
        pass

    def _jotcookie(self):
        for part in (self.headers.get("Cookie") or "").split(";"):
            k, _, v = part.strip().partition("=")
            if k == "jot":
                return v
        return ""

    def auth_ok(self):
        return (not self.auth_req) or OWNER_SESSIONS.accept(self._jotcookie(), TOKEN)

    def _set_cookie(self):
        return [("Set-Cookie", "jot=%s; Path=/; HttpOnly; SameSite=Strict" % OWNER_SESSIONS.issuer())]

    def host_ok(self):
        return re.fullmatch(r"(?:127\.0\.0\.1|localhost)(?::[0-9]{1,5})?",
                            self.headers.get("Host", "")) is not None

    role = "owner"

    def allowed(self, method, path):
        return True

    def send(self, code, body, ctype="application/json", extra=None):
        if not isinstance(body, bytes):
            body = body.encode("utf-8")
        self.send_response(code)
        for k, v in (extra or []):
            self.send_header(k, v)
        self.send_header("Content-Type", ctype + "; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy",
                         "frame-ancestors 'self'; base-uri 'none'; object-src 'none'; form-action 'self'")
        self.end_headers()
        self.wfile.write(body)

    def send_file(self, f: Path):
        """Serve an attachment with byte-range support (needed for video / audio seeking)."""
        size = f.stat().st_size
        start, end, status = 0, size - 1, 200
        rng = self.headers.get("Range")
        if rng and rng.startswith("bytes=") and size:
            try:
                a, b = rng[6:].split(",")[0].split("-", 1)
                if a == "":
                    start = max(0, size - int(b))
                else:
                    start = int(a)
                    end = min(int(b), size - 1) if b else size - 1
                if start > end or start >= size:
                    raise ValueError
                status = 206
            except Exception:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
        self.send_response(status)
        mime = mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        self.send_header("X-Content-Type-Options", "nosniff")
        inline_media = mime == "application/pdf" or (
            mime.startswith(("image/", "video/", "audio/")) and mime != "image/svg+xml"
        )
        if not inline_media:
            self.send_header("Content-Disposition", "attachment")
            self.send_header("Content-Security-Policy", "sandbox; default-src 'none'")
        self.send_header("Content-Type", mime)
        self.send_header("Accept-Ranges", "bytes")
        self.send_header("Content-Length", str(max(0, end - start + 1)))
        if status == 206:
            self.send_header("Content-Range", f"bytes {start}-{end}/{size}")
        self.send_header("Cache-Control", "max-age=3600")
        self.end_headers()
        try:
            with open(f, "rb") as fh:
                fh.seek(start)
                left = end - start + 1
                while left > 0:
                    chunk = fh.read(min(1 << 20, left))
                    if not chunk:
                        break
                    self.wfile.write(chunk)
                    left -= len(chunk)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def asset(self, name):
        if not name or "/" in name or "\\" in name or name.startswith("."):
            raise ValueError("bad name")
        f = safe("_assets/" + name)
        if ASSETS.is_symlink() or f != ASSETS.resolve() / name or not f.is_file():
            raise FileNotFoundError(name)
        return f

    def do_GET(self):
        if not self.host_ok():
            return self.send(403, "{}")
        if not self.path.startswith("/") or self.path.startswith("//"):
            return self.send(400, "{}")
        u = urlparse(self.path)
        q = parse_qs(u.query)
        if TOKEN and self.auth_req:
            jt = q.get("jt", [""])[0]
            if jt and _hmac.compare_digest(jt.encode(), TOKEN.encode()):
                if not REQUEST_BUDGET.admit(self.client_address[0], "authentication"):
                    return self.send(429, json.dumps({"error":"Too many session starts."}))
                self.send_response(302)
                self.send_header("Location", u.path or "/")
                for k, v in self._set_cookie():
                    self.send_header(k, v)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            if u.path == "/clip" and q.get("k", [""])[0] and _hmac.compare_digest(q["k"][0].encode(), clip_key().encode()):
                return self.send(200, CLIP_HTML, "text/html", self._set_cookie())
            if u.path not in ("/api/ping", "/oauth/cb") and not self.auth_ok():
                return self.send(403, "<body style='font:15px -apple-system,sans-serif;padding:40px'>This page only opens from the highhxapp app.</body>", "text/html")
        if not self.allowed("GET", u.path):
            return self.send(403, json.dumps({"error": "Not allowed here"}))
        try:
            if u.path == "/":
                return self.send(200, workspace_page(), "text/html")
            if u.path == "/api/workspace_module" and self.role == "owner":
                name = q.get("name", [""])[0]
                if name not in LAZY_WORKSPACES:
                    return self.send(404, "{}")
                return self.send(200, asset("frontend/" + name), "text/javascript")
            if u.path == "/api/pulse":
                return self.send(200, json.dumps(pulse(q.get("cid", [""])[0], q.get("who", ["?"])[0], q.get("path", [""])[0], self.role)))
            if u.path == "/api/integrations":
                return self.send(200, json.dumps(integ_public()))
            if u.path == "/api/oauth_start":
                return self.send(200, json.dumps(oauth_start(q.get("p", [""])[0])))
            if u.path == "/oauth/cb":
                try:
                    p_ = oauth_callback(q)
                    return self.send(200, OAUTH_DONE % ("✅", "Connected to " + OAUTH_P[p_]["name"], "You can close this tab and go back to highhxapp."), "text/html")
                except Exception as e:
                    return self.send(200, OAUTH_DONE % ("⚠️", "Could not connect", str(e).replace("<", "&lt;")), "text/html")
            if u.path == "/api/cal":
                _BG.on = q.get("auto", [""])[0] == "1"
                try:
                    return self.send(200, json.dumps({"events": cal_events(q.get("from", [""])[0], q.get("to", [""])[0])}))
                finally:
                    _BG.on = False
            if u.path == "/api/mail":
                _BG.on = q.get("auto", [""])[0] == "1"
                try:
                    return self.send(200, json.dumps(mail_list(q.get("q", [""])[0], int(q.get("n", ["30"])[0]), int(q.get("off", ["0"])[0]), q.get("fresh", [""])[0] == "1")))
                finally:
                    _BG.on = False
            if u.path == "/api/mail_get":
                return self.send(200, json.dumps(mail_get(q.get("uid", [""])[0])))
            if u.path == "/api/ics":
                body = ics_text(q.get("title", ["Event"])[0], q.get("start", [""])[0], q.get("end", [""])[0], q.get("desc", [""])[0], q.get("loc", [""])[0])
                return self.send(200, body, "text/calendar")
            if u.path == "/api/comments":
                return self.send(200, json.dumps({"items": comments_get(q.get("id", [""])[0])}))
            if u.path == "/api/comments_count":
                return self.send(200, json.dumps(comments_counts()))
            if u.path == "/api/share":
                return self.send(200, json.dumps(share_info()))
            if u.path == "/clip":
                return self.send(200, CLIP_HTML, "text/html")
            if u.path == "/api/tools_meta":
                return self.send(200, json.dumps(tools_meta()))
            if u.path == "/api/pack_status":
                return self.send(200, json.dumps(pack_status()))
            if u.path == "/api/conv_targets":
                return self.send(200, json.dumps({"targets": conv_targets(q.get("ext", [""])[0]), "out": str(CONV_OUT)}))
            if u.path == "/api/release_notes":
                changelog=Path(__file__).resolve().parent.parent/"CHANGELOG.md"
                return self.send(200,json.dumps({"notes":changelog.read_text(encoding="utf8")[:100000]}))
            if u.path == "/api/about":
                return self.send(200, json.dumps({"version": VERSION, "build": BUILD, "repo": REPO, "site": SITE, "support_email": SUPPORT_EMAIL, "donate_url": DONATE_URL, "can_send": bool(FEEDBACK_URL)}))
            if u.path == "/api/usage_info":
                return self.send(200, json.dumps({"on": bool(cfg_load().get("usage_on")), "can_send": bool(FEEDBACK_URL), "payload": usage_payload()}))
            if u.path == "/api/update_check":
                return self.send(200, json.dumps({k: v for k, v in update_check().items() if not k.startswith("_")}))
            if u.path == "/api/whatsnew":
                return self.send(200, json.dumps(release_notes(parse_qs(u.query).get("v", [VERSION])[0])))
            if u.path == "/api/update_state":
                return self.send(200, json.dumps(UPDATE_STATE))
            if u.path == "/api/diagnostics":
                return self.send(200, json.dumps({"text": diagnostics_text()}))
            if u.path == "/api/backups":
                return self.send(200, json.dumps(backups_list()))
            if u.path == "/api/licenses":
                return self.send(200, json.dumps({"licenses": asset('resources/licenses.txt'), "privacy": asset('resources/privacy.txt')}))
            if u.path == "/api/clipkey":
                return self.send(200, json.dumps({"key": clip_key()}))
            if u.path == "/quick":
                return self.send(200, asset("frontend/quick.html"), "text/html")
            if u.path == "/api/ping":
                return self.send(200, json.dumps({"ok": True, "build": BUILD}))
            if u.path == "/api/tree":
                return self.send(200, json.dumps({"root": str(ROOT), "role": self.role, "folders": tree(), "pins": valid_pins(),
                                                  "trash": len(trash_list()), "build": BUILD, "version": VERSION}))
            if u.path == "/api/run_langs":
                return self.send(200, json.dumps(run_langs()))
            if u.path == "/api/plugins":
                return self.send(200, json.dumps(plugins_list()))
            if u.path == "/api/pdata":
                f = pdata_path(q.get("id", [""])[0])
                return self.send(200, json.dumps({"data": _jload(f, None)}))
            if u.path == "/api/gh":
                return self.send(200, json.dumps(gh_get(q.get("path", [""])[0])))
            if u.path == "/api/briefing":
                return self.send(200, json.dumps(briefing_tasks()))
            if u.path == "/api/workbook_export":
                store = WorkbookStore(ROOT)
                workbook = store.load(q.get("id", [""])[0])
                mode = q.get("format", ["xlsx"])[0]
                if mode == "xlsx":
                    payload = export_xlsx(workbook["document"])
                    mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                elif mode == "csv":
                    data = store.calculate(workbook, q.get("sheet", [None])[0])
                    sheet = next(sheet for sheet in workbook["document"]["sheets"] if sheet["id"] == data["sheet"])
                    payload = export_csv(sheet, data["values"])
                    mime = "text/csv"
                else:
                    raise ValueError("Unknown workbook export format.")
                return self.send(200, payload, mime, [("Content-Disposition", f'attachment; filename="workbook.{mode}"')])
            if u.path == "/api/book_export":
                kind = q.get("format", ["epub"])[0]
                store = BookStore(ROOT)
                book = store.load(q.get("id", [""])[0])
                if not book["chapters"]:
                    raise ValueError("Add a chapter before publishing.")
                if kind not in ("epub", "html", "slides", "markdown", "docx", "preview", "check"):
                    raise ValueError("Unknown book export format.")
                publisher = BookPublisher(store, book, "epub" if kind == "check" else "html" if kind == "preview" else kind)
                if kind in ("epub", "check"):
                    payload, report = publisher.epub()
                    if kind == "check":
                        return self.send(200, json.dumps({**report, "warnings": publisher.warnings}))
                    mime, suffix = "application/epub+zip", "epub"
                elif kind == "docx":
                    payload = WordBook(publisher).package()
                    mime, suffix = "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "docx"
                elif kind == "markdown":
                    payload, mime, suffix = publisher.markdown(), "text/markdown", "md"
                else:
                    payload, mime, suffix = publisher.html(slides=kind == "slides"), "text/html", "html"
                if kind == "preview":
                    return self.send(200, payload, mime, [
                        ("Content-Security-Policy", "default-src 'none'; img-src data:; style-src 'unsafe-inline'; frame-ancestors 'self'"),
                    ])
                return self.send(200, payload, mime, [("Content-Disposition", f'attachment; filename="book.{suffix}"')])
            if u.path == "/api/canvas_file":
                return self.send_file(CanvasStore(ROOT).attachment(q.get("path", [""])[0]))
            if u.path == "/api/search":
                offset = int(q.get("offset", ["0"])[0])
                items = NoteSearch(ROOT).search(
                    q.get("q", [""])[0], q.get("folder", [""])[0],
                    after=q.get("after", [""])[0], before=q.get("before", [""])[0],
                    file_type=q.get("type", ["notes"])[0], limit=31, offset=offset,
                )
                return self.send(200, json.dumps({"items": items[:30], "next": offset + 30 if len(items) > 30 else None}))
            if u.path == "/api/note":
                note = NOTES.load(q["path"][0])
                return self.send(200, json.dumps(note.payload(raw=q.get("raw", [""])[0] == "1")))
            if u.path.startswith("/asset/"):
                try:
                    return self.send_file(self.asset(unquote(u.path[7:])))
                except FileNotFoundError:
                    return self.send(404, "{}")
            if u.path == "/api/sheet":
                f = self.asset(q["name"][0])
                res = read_sheet(f, int(q.get("sheet", ["0"])[0]), int(q.get("limit", ["3000"])[0]))
                return self.send(200, json.dumps(res))
            if u.path == "/api/history":
                d = HIST / hist_key(rel(note_path(q["path"][0])))
                items = []
                for f in sorted(d.glob("*.md"), reverse=True) if d.exists() else []:
                    t = f.read_text(encoding="utf-8")
                    items.append({"id": f.stem, "ts": f.stat().st_mtime, "size": len(t),
                                  "preview": " ".join(t.split("\n", 1)[1].split())[:90] if "\n" in t else ""})
                return self.send(200, json.dumps({"items": items}))
            if u.path == "/api/portable_vault_export" and self.role == "owner":
                with tempfile.TemporaryDirectory(prefix="highhx-portable-") as folder:
                    path = Path(folder) / "HIGHHXAPP-Obsidian.zip"
                    PortableVault(ROOT).export(path)
                    return self.send_file(path)
            if u.path == "/api/capture_file" and self.role == "owner":
                capture = MAC_CAPTURE.access(MAC_CAPTURE.token(q.get("key", [""])[0]))
                return self.send_file(capture)
            if u.path == "/api/history_get":
                d = HIST / hist_key(rel(note_path(q["path"][0])))
                vid = q["id"][0]
                if not re.fullmatch(r"[\d\-]+", vid):
                    raise ValueError("bad id")
                return self.send(200, json.dumps({"content": split_meta((d / (vid + ".md")).read_text(encoding="utf-8"))[0]}))
            if u.path == "/api/schema":
                return self.send(200, json.dumps(schema_load()))
            if u.path == "/api/extract":   # a file already attached to a note
                nm = parse_qs(u.query).get("asset", [""])[0]
                p = self.asset(nm)
                return self.send(200, json.dumps({"text": extract_text(p.name, p.read_bytes()), "title": p.stem}))
            if u.path == "/api/linkinfo":
                return self.send(200, json.dumps(link_info(parse_qs(u.query).get("url", [""])[0])))
            if u.path == "/api/voices":
                return self.send(200, json.dumps({"voices": say_voices()}))
            if u.path == "/api/say":
                f = say_file(q.get("t", [""])[0], q.get("v", [""])[0], q.get("r", ["190"])[0])
                return self.send_file(f)
            if u.path == "/api/trash":
                return self.send(200, json.dumps({"items": trash_list(), "days": TRASH_DAYS}))
            if u.path == "/api/config":
                c = cfg_load()
                reg = reminders_load()
                up = sorted((dict(v, id=k) for k, v in reg.items() if not v["sent"]), key=lambda v: v["due"])[:20]
                return self.send(200, json.dumps({"config": c, "upcoming": up}))
            if u.path == "/api/storage":
                return self.send(200, json.dumps(storage_info()))
            self.send(404, "{}")
        except Exception as e:
            if not isinstance(e, ValueError):
                diag_log(self.path.split("?")[0], e)
            self.send(400, json.dumps({"error": str(e)}))

    def do_POST(self):
        route = self.path.split("?", 1)[0]
        request_data = None
        origin = self.headers.get("Origin")
        same_origin = origin == "http://" + self.headers.get("Host", "")
        if (not self.host_ok() or self.headers.get("X-Notes") != "1" or not self.auth_ok()
                or (origin is not None and not same_origin)
                or self.headers.get("Sec-Fetch-Site") in {"cross-site", "same-site"}):
            _audit(route, "unknown", {}, 403)
            return self.send(403, "{}")
        group = "upload" if route in ("/api/upload", "/api/conv_stage") else "room" if self.role != "owner" else "workspace" if route in AUDITED else None
        if group and not REQUEST_BUDGET.admit(self._jotcookie() or self.client_address[0], group):
            return self.send(429, json.dumps({"error": "Too many requests. Try again shortly."}), extra=[("Retry-After", "60")])
        try:
            u = urlparse(self.path)
            n = int(self.headers.get("Content-Length", 0))
            if n < 0 or self.headers.get("Transfer-Encoding"):
                return self.send(400, json.dumps({"error": "Invalid request length."}))
            if not self.allowed("POST", u.path):
                _audit(route, self.role, {}, 403)
                return self.send(403, json.dumps({"error": "You can only look at this note (view-only link)."}))
            if u.path == "/api/extract":   # file picked in the Reader -> plain text
                if n > 60 * 1024 * 1024:
                    raise ValueError("That file is too large to read aloud (limit 60 MB)")
                nm = os.path.basename(parse_qs(u.query).get("name", ["file.txt"])[0])
                return self.send(200, json.dumps({"text": extract_text(nm, self.rfile.read(n)), "title": os.path.splitext(nm)[0]}))
            if u.path == "/api/conv_stage":
                if n > MAX_UPLOAD:
                    return self.send(413, json.dumps({"error": "That file exceeds 2 GB."}))
                return self.send(200, json.dumps(conv_stage(parse_qs(u.query).get("name", ["file"])[0], self.rfile, n)))
            if u.path == "/api/upload":  # pasted / dropped / attached file (streamed to disk)
                if n > MAX_UPLOAD:
                    raise ValueError("That file is too large (limit 2 GB)")
                return self.send(200, json.dumps(self.upload(parse_qs(u.query).get("name", ["file"])[0], n)))
            if n > 32 * 1024 * 1024:
                return self.send(413, json.dumps({"error": "JSON request exceeds 32 MB."}))
            raw = self.rfile.read(n)
            if len(raw) != n:
                return self.send(400, json.dumps({"error": "Incomplete request body."}))
            d = request_data = json.loads(raw or b"{}", parse_constant=reject_json_constant)
            if not isinstance(d, dict):
                return self.send(400, json.dumps({"error": "Expected a JSON object."}))
            validate_json(d)
            response = self.act(u.path, d)
            if route in AUDITED:_audit(route, self.role, d, 200)
            headers = [("Set-Cookie", "jot=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict")] if route == "/api/end_session" else None
            self.send(200, json.dumps(response), extra=headers)
        except Exception as e:
            if route in AUDITED:_audit(route, self.role, request_data, 400)
            if not isinstance(e, ValueError):
                diag_log(self.path.split("?")[0], e)
            self.send(400, json.dumps({"error": str(e)}))

    def upload(self, original, n):
        original = os.path.basename(original or "file")
        stem, ext = os.path.splitext(original)
        stem = re.sub(r"[^\w.\-]+", "_", stem, flags=re.UNICODE).strip("._-") or "file"
        ext = re.sub(r"[^A-Za-z0-9]", "", ext)[:10].lower()
        if ASSETS.is_symlink():
            raise ValueError("Attachment storage must be a regular local folder.")
        ASSETS.mkdir(exist_ok=True)
        suffix = "." + ext if ext else ""
        left = n
        with tempfile.NamedTemporaryFile(dir=ASSETS,prefix=".highhx-upload-",delete=False) as staging:
            temporary = Path(staging.name)
            try:
                while left:
                    chunk = self.rfile.read(min(1 << 20, left))
                    if not chunk:
                        raise ValueError("Upload was interrupted")
                    staging.write(chunk)
                    left -= len(chunk)
                staging.flush()
                os.fsync(staging.fileno())
                staging.close()
                name = stem[:80] + suffix
                index = 2
                while True:
                    dest = ASSETS / name
                    try:
                        os.link(temporary, dest)
                        break
                    except FileExistsError:
                        name = f"{stem[:80]}-{index}{suffix}"
                        index += 1
            finally:
                temporary.unlink(missing_ok=True)
        return {"name": name, "display": re.sub(r"[\[\]\n]", " ", original), "size": dest.stat().st_size,
                "kind": kind_of(name)}

    def act(self, path, d):
        if path in ("/api/save", "/api/props", "/api/new_note", "/api/move", "/api/rename_folder",
                    "/api/delete_note", "/api/delete_folder", "/api/restore", "/api/synced_block"):
            with NOTE_WRITES:
                return self._act(path,d)
        return self._act(path,d)

    def _act(self, path, d):
        if path == "/api/end_session":
            if self.role!="owner":raise ValueError("Only the local owner can end this session.")
            return {"ended": OWNER_SESSIONS.revoke(self._jotcookie())}
        if OWNER_API.has(path):
            return OWNER_API.act(path, d, RequestContext(self.role, self._jotcookie()))
        if path == "/api/diagram_render":
            return {"svg": PlantUML().render(d.get("source", ""))}
        if path == "/api/workbooks":
            return WorkbookStore(ROOT).action(d)
        if path == "/api/books":
            return BookStore(ROOT).action(d)
        if path == "/api/crm":
            return CRMStore(ROOT).action(d)
        if path == "/api/local_sync":
            return LocalSync(ROOT).action(d)
        if path == "/api/invoices":
            return finance_json(InvoiceStore(ROOT).action(d))
        if path == "/api/finance":
            return finance_json(FinanceStore(ROOT).action(d))
        if path == "/api/productivity":
            return ProductivityStore(ROOT).action(d)
        if path == "/api/projects":
            return ProjectStore(ROOT).action(d)
        if path == "/api/canvas":
            canvases = CanvasStore(ROOT)
            action = d.get("action")
            if action == "list":
                return {"items": canvases.list()}
            if action == "validate":
                canvases.validate(d.get("document"))
                return {"ok": True}
            if action == "load":
                return canvases.load(d.get("name", ""))
            if action == "create":
                return canvases.create(d.get("title", ""), d.get("document"))
            if action == "save":
                return canvases.save(d.get("name", ""), d.get("revision", ""), d.get("document"))
            raise ValueError("Unknown canvas action.")
        if path == "/api/sqlite_files":
            return {"files": SQLiteExplorer(ROOT).files()}
        if path == "/api/sqlite_schema":
            return {"tables": SQLiteExplorer(ROOT).schema(d.get("file", ""))}
        if path == "/api/sqlite_describe":
            return SQLiteExplorer(ROOT).describe(d.get("file", ""), d.get("table", ""))
        if path == "/api/sqlite_cancel":
            return {"cancelled": SQLITE_QUERIES.cancel(d.get("id", ""))}
        if path == "/api/sqlite_query":
            explorer = SQLiteExplorer(ROOT)
            arguments = d.get("file", ""), d.get("sql", ""), d.get("offset", 0)
            if "id" not in d:
                return explorer.query(*arguments)
            with SQLITE_QUERIES.start(d["id"]) as signal:
                return explorer.query(*arguments, cancelled=signal)
        if path == "/api/database_health":
            if self.role != "owner":
                raise ValueError("Storage details require the local owner session.")
            results = []
            for filename in sorted(APPLICATION_DATABASES):
                database = ROOT / filename
                if not database.exists() and not database.is_symlink():
                    continue
                try:
                    results.append({"name": filename, **LocalDatabase.inspect(database)})
                except (sqlite3.Error, OSError, ValueError) as error:
                    results.append({"name": filename, "error": str(error)})
            return {"databases": results}
        if path == "/api/search_check":
            return {"documents": NoteSearch(ROOT).check()}
        if path == "/api/search_rebuild":
            NoteSearch(ROOT).search("", rebuild=True)
            return {"ok": True}
        if path == "/api/save":
            p = note_path(d["path"])
            content = d["content"]
            if not p.exists():
                raise ValueError("This note was renamed or removed by someone else. Open it again from the list.")
            old = p.read_text(encoding="utf-8")
            base = d.get("base")
            if base is not None and not d.get("force") and p.stat().st_mtime > float(base) + 0.002:
                ob = split_meta(old)[0]
                if ob != content:
                    return {"conflict": True, "theirs": ob, "mtime": p.stat().st_mtime}
            explicit_header = None
            if d.get("raw"):
                content, yaml_values, explicit_header = split_yaml(content, strict=True)
            snapshot(p, old)
            renamed = None
            want = clean_name(content)
            if want != p.stem:
                np = unique(p.parent, want, ignore=p)
                if np != p:
                    old_rel = rel(p)
                    p.rename(np)
                    p = np
                    pins_edit(lambda x: rel(np) if x == old_rel else x)
                    hist_move(old_rel, rel(np))
                    renamed = {old_rel: rel(np)}
            props = d["props"] if "props" in d else split_meta(old)[1]
            updated = explicit_header + content if explicit_header else join_meta(content, props, original=old)
            write_atomic(p, updated)
            linked = _update_note_links(renamed) if renamed else []
            return {"path": rel(p), "mtime": p.stat().st_mtime, "updated_links": linked}
        if path == "/api/props":
            changes = NOTES.update_properties(d["path"], d["props"])
            return {"props":changes.metadata,"mtime":changes.modified}
        if path == "/api/schema":
            folder, sch = d["folder"], d["schema"]
            if not isinstance(sch, dict) or len(json.dumps(sch)) > 60000:
                raise ValueError("bad schema")
            schema_edit(lambda s: s.__setitem__(folder, sch))
            return {}
        if path == "/api/integrations":
            return integ_set(d)
        if path == "/api/parse_due":
            m = REM_RE.search(d.get("text", ""))
            if not m:
                return {"due": None}
            try:
                return {"due": parse_due(m.group(1), m.group(2), datetime.now()).isoformat()}
            except Exception:
                return {"due": None}
        if path == "/api/cal_test":
            _safe_url(d["url"].replace("webcal://", "https://"))
            final, text = fetch_page(d["url"].replace("webcal://", "https://"), 8_000_000)
            evs = parse_ics(text)
            if "BEGIN:VCALENDAR" not in text:
                raise ValueError("That link is not a calendar (iCal) link.")
            return {"count": len(evs)}
        if path == "/api/run":
            return run_code(d.get("lang", ""), str(d.get("code", "")), str(d.get("stdin", "")))
        if path == "/api/pdata":
            f = pdata_path(d.get("id", ""))
            PDATA.mkdir(exist_ok=True)
            write_atomic(f, json.dumps(d.get("data")))
            return {"ok": True}
        if path == "/api/plugins_off":
            disabled = d.get("off")
            if not isinstance(disabled, list) or len(disabled) > 4096 or any(
                    not isinstance(key, str) or len(key) > 256 for key in disabled):
                raise ValueError("Invalid disabled plugin list")
            write_atomic(PLUG_OFF, json.dumps({"off": list(dict.fromkeys(disabled))}))
            return {"ok": True}
        if path == "/api/git_clone":
            return git_clone(d)
        if path.startswith(("/api/fs_", "/api/term_", "/api/git_")) or path in ("/api/proj_tasks", "/api/lint"):
            return ide_act(path, d)
        if path == "/api/update_rollback":
            if self.role != "owner" or d.get("confirmed") is not True:
                raise ValueError("Confirm the rollback in the local owner session.")
            return update_rollback()
        if path == "/api/update_install":
            try:
                return update_install()
            except ValueError as ex:
                UPDATE_STATE.update(phase="", err=str(ex))
                raise
        if path == "/api/backup":
            return backup_now("manual")
        if path == "/api/backup_restore":
            return backup_restore(str(d.get("name", "")))
        if path == "/api/backup_reveal":
            if sys.platform == "darwin":
                BACKUP_DIR.mkdir(parents=True, exist_ok=True)
                tgt = Path(str(d.get("path") or BACKUP_DIR)).resolve()
                if not (tgt == BACKUP_DIR.resolve() or BACKUP_DIR.resolve() in tgt.parents or (tgt.parent == ROOT.parent.resolve() and tgt.name.startswith("highhxapp restored"))):
                    raise ValueError("Not a backup location")
                subprocess.Popen(["open", "-R", str(tgt)])  # only shows it in Finder
            return {"ok": sys.platform == "darwin", "dir": str(BACKUP_DIR)}
        if path == "/api/plugin_save":
            fn = str(d.get("file", ""))
            if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}\.js", fn):
                raise ValueError("Use a simple file name like my-plugin.js")
            src = str(d.get("src", ""))
            if len(src) > 300000:
                raise ValueError("That plugin is too big")
            PLUG_DIR.mkdir(exist_ok=True)
            write_atomic(PLUG_DIR / fn, src)
            plugin_trust_set(fn, src)  # you wrote it in highhxapp, so it is yours
            return {"ok": True, "file": fn}
        if path == "/api/plugin_revoke":
            if self.role != "owner":
                raise ValueError("Only the local owner can change plugin trust.")
            plugin_revoke(str(d.get("file", "")))
            return {"ok": True}
        if path == "/api/plugin_trust":
            fn = str(d.get("file", ""))
            if not re.fullmatch(r"[A-Za-z0-9_.-]{1,60}\.js", fn):
                raise ValueError("Bad file name")
            src = (PLUG_DIR / fn).read_text(encoding="utf-8")[:300000]
            if _sha(src) != d.get("sha"):
                raise ValueError("That plugin changed while you were looking at it. Review it again.")
            plugin_trust_set(fn, src)
            return {"ok": True}
        if path == "/api/plugin_delete":
            fn = str(d.get("file", ""))
            if not re.fullmatch(r"[A-Za-z0-9_-]{1,40}\.js", fn):
                raise ValueError("Bad file name")
            plugin_revoke(fn)
            (PLUG_DIR / fn).unlink(missing_ok=True)
            return {"ok": True}
        if path == "/api/plugins_open":
            PLUG_DIR.mkdir(exist_ok=True)
            if not any(PLUG_DIR.glob("*.js")):
                (PLUG_DIR / "hello.js").write_text(PLUG_EXAMPLE, encoding="utf-8")
            if sys.platform == "darwin":
                subprocess.Popen(["open", str(PLUG_DIR)])
            return {"ok": True, "dir": str(PLUG_DIR)}
        if path == "/api/notify":
            return notify(str(d.get("title", "highhxapp"))[:80], str(d.get("body", ""))[:200])
        if path == "/api/task_done":
            return task_done(str(d.get("path", "")), str(d.get("raw", "")))
        if path == "/api/mail_reply":
            uid = str(d.get("uid", ""))
            if not uid.startswith("a:"):
                raise ValueError("Replying from inside highhxapp works with your Mac's Mail app (Allow access under Email).")
            return mac_mail_reply(uid[2:], str(d.get("body", "")), bool(d.get("all")))
        if path == "/api/usage_hit":
            usage_hit(d.get("k", ""))
            return {}
        if path == "/api/feedback_preview":
            return {"payload": feedback_payload(d)}
        if path == "/api/feedback_send":
            return feedback_send(d)
        if path == "/api/pack_install":
            pack_install()
            return pack_status()
        if path == "/api/tool_run":
            srcs = [conv_source(x) for x in (d.get("files") or [])][:80]
            return tool_run(str(d.get("tool", "")), srcs, d.get("opts") or {})
        if path == "/api/conv_do":
            src, nm = conv_source(d)
            return convert_file(src, nm, str(d.get("to", "")).lower())
        if path == "/api/conv_merge":
            items = [conv_source({"id": i}) for i in (d.get("ids") or [])][:60]
            if len(items) < 2:
                raise ValueError("Add at least two pictures.")
            return convert_images_to_pdf(items)
        if path == "/api/conv_reveal":
            p = Path(str(d.get("path", ""))).resolve()
            if CONV_OUT.resolve() != p and CONV_OUT.resolve() not in p.parents:
                raise ValueError("That is not one of your converted files.")
            if sys.platform == "darwin":
                subprocess.Popen(["open", "-R", str(p)] if p.is_file() else ["open", str(p)])
            return {"ok": sys.platform == "darwin"}
        if path == "/api/mac_test":
            what = d.get("what")
            if what == "cal":
                mac_probe()
            else:
                mac_mail_list("", 1)
            integ_set({"mac": {what: True}})
            return {"ok": True}
        if path == "/api/mail_test":
            im, m = _imap()
            im.logout()
            return {"ok": True}
        if path == "/api/ics_open":
            f = Path(tempfile.gettempdir()) / "jot-event.ics"
            f.write_text(ics_text(d.get("title", "Event"), d["start"], d["end"], d.get("desc", ""), d.get("loc", "")), encoding="utf-8")
            if sys.platform == "darwin":
                subprocess.Popen(["open", str(f)])
                return {"ok": True}
            return {"ok": False}
        if path == "/api/comment":
            return comment_edit(d)
        if path == "/api/share":
            return share_set(d)
        if path == "/api/clip":
            return clip_url(d.get("url", ""))
        if path == "/api/new_note":
            p = unique(note_folder(d["folder"]), "Untitled")
            p.write_text("", encoding="utf-8")
            return {"path": rel(p)}
        if path == "/api/share_inbox":
            return SHARE_INBOX.save(ROOT, d)
        if path == "/api/quick":
            text = d["text"].strip()
            p = unique(ROOT / "Inbox", clean_name(text))
            write_atomic(p, text)
            return {"path": rel(p)}
        if path == "/api/discard":  # delete a note only if it is empty
            p = note_path(d["path"])
            if p.exists() and not p.read_text(encoding="utf-8").strip():
                p.unlink()
            return {}
        if path == "/api/periodic":
            return {"path": PeriodicNotes(ROOT).open(d.get("period", ""), datetime.now().date())}
        if path == "/api/daily":  # open today's note, creating it (with yesterday's open to-dos) if needed
            folder = ROOT / "Daily"
            folder.mkdir(exist_ok=True)
            title = datetime.now().strftime("%Y-%m-%d %A")
            p = folder / (clean_name(title) + ".md")
            if not p.exists():
                carry = []
                older = sorted((f for f in folder.glob("*.md") if f.name < p.name), key=lambda f: f.name)
                if older:
                    try:
                        lines = older[-1].read_text(encoding="utf-8").split("\n")
                        carry = [l.rstrip() for l in lines if re.match(r"^- \[ \] +\S", l)]
                    except Exception:
                        pass
                write_atomic(p, title + "\n" + "\n".join(carry) + ("\n" if carry else ""))
            return {"path": rel(p)}
        if path == "/api/pin":
            p = safe(d["path"])
            if not p.is_file():
                raise ValueError("note not found")
            r = rel(p)
            pins_edit(lambda x: None if x == r else x)
            if d.get("pinned"):
                pins_save(pins_load() + [r])
            return {}
        if path == "/api/new_folder":
            return {"name": create_vault_folder(d["name"], d.get("parent", ""))}
        if path == "/api/rename_folder":
            folder = note_folder(d["name"])
            old_name = rel(folder)
            paths = [rel(note) for note in vault_notes() if folder in note.parents]
            new_name = rename_vault_folder(d["name"], d["new"])
            if new_name != old_name:
                _update_note_links({path:new_name+path[len(old_name):] for path in paths})
            return {"name": new_name}
        if path == "/api/delete_note":
            p = note_path(d["path"])
            r = rel(p)
            trash_item(p, "note")
            pins_edit(lambda x: None if x == r else x)
            return {}
        if path == "/api/delete_folder":
            p = note_folder(d["name"])
            name = rel(p)
            if name in (".", "Inbox"):
                raise ValueError("This folder can't be deleted")
            trash_item(p, "folder")
            pins_edit(lambda x: None if x.startswith(name + "/") else x)
            return {}
        if path == "/api/move":
            p = note_path(d["path"])
            dest = unique(note_folder(d["folder"]), p.stem, ignore=p)
            if dest != p:
                old = rel(p)
                shutil.move(str(p), str(dest))
                pins_edit(lambda x: rel(dest) if x == old else x)
                hist_move(old, rel(dest))
                _update_note_links({old:rel(dest)})
            return {"path": rel(dest)}
        if path == "/api/restore":
            return {"path": trash_restore(d["id"])}
        if path == "/api/purge":
            trash_purge(d["id"])
            return {}
        if path == "/api/empty_trash":
            for it in trash_list():
                trash_purge(it["id"])
            return {}
        if path == "/api/stat":
            out = {}
            for nm in d.get("names", [])[:200]:
                try:
                    f = self.asset(nm)
                    out[nm] = {"size": f.stat().st_size, "kind": kind_of(nm)}
                except Exception:
                    out[nm] = {"missing": True, "kind": kind_of(nm)}
            return out
        if path in ("/api/open", "/api/reveal"):
            f = self.asset(d["name"])
            (DESKTOP.reveal if path == "/api/reveal" else DESKTOP.open)(f)
            return {"ok": True}
        if path == "/api/reveal_root":
            DESKTOP.open(ROOT)
            return {"ok": True}
        if path == "/api/config":
            c = cfg_load()
            if "ntfy_topic" in d:
                t = str(d["ntfy_topic"]).strip()
                if d["ntfy_topic"] == "new":
                    t = "jot-" + os.urandom(6).hex()
                if not re.fullmatch(r"[A-Za-z0-9_-]{4,64}", t):
                    raise ValueError("Topic: 4-64 letters, numbers, - or _")
                c["ntfy_topic"] = t
            if "ntfy_server" in d:
                sv = str(d["ntfy_server"]).strip().rstrip("/")
                if not re.match(r"https?://", sv):
                    raise ValueError("Server must start with https://")
                c["ntfy_server"] = sv
            if "mac" in d:
                c["mac"] = bool(d["mac"])
            if "usage_on" in d:
                c["usage_on"] = bool(d["usage_on"])
                if not c["usage_on"]:
                    usage_clear()
            cfg_save(c)
            return {"config": c}
        if path == "/api/notify_test":
            return notify("highhxapp", "Test from highhxapp \u2713 - reminders will arrive here")
        if path == "/api/reminders_check":
            check_reminders()
            return {}
        if path == "/api/clean_orphans":
            info = storage_info()
            for nm in info["orphans"]:
                (ASSETS / nm).unlink(missing_ok=True)
            return {"removed": len(info["orphans"]), "freed": info["orphan_size"]}
        raise ValueError("unknown action")


def storage_info():
    """How much room attachments use, and which files no note refers to any more."""
    used = CanvasStore(ROOT).asset_names() | ProjectStore(ROOT).asset_names() | FinanceStore(ROOT).asset_names() | CRMStore(ROOT).asset_names() | BookStore(ROOT).asset_names()
    pats = [vault_notes()]
    for base in (TRASH, HIST):
        if base.exists():
            pats.append(base.rglob("*.md"))
    for it in pats:
        for f in it:
            try:
                used.update(re.findall(r"(?:\.\./)*_assets/([^)\s]+)", f.read_text(encoding="utf-8")))
            except Exception:
                pass
    files = [f for f in ASSETS.iterdir() if f.is_file() and not f.name.startswith(".")] if ASSETS.exists() else []
    orphans = [f for f in files if f.name not in used]
    return {"count": len(files), "size": sum(f.stat().st_size for f in files),
            "orphans": [f.name for f in orphans], "orphan_size": sum(f.stat().st_size for f in orphans)}


def watch_parent(pid, stop):
    """Request the ordinary server shutdown when its native parent exits."""
    while True:
        time.sleep(0.5)
        try:
            os.kill(pid, 0)
        except ProcessLookupError:
            stop()
            return
        except PermissionError:
            return


def cfg_load():
    c = {"ntfy_server": "https://ntfy.sh", "ntfy_topic": "", "mac": True}
    try:
        c.update(json.loads(CONFIG.read_text(encoding="utf-8")))
    except Exception:
        pass
    if not c["ntfy_topic"]:
        c["ntfy_topic"] = "jot-" + os.urandom(6).hex()
        cfg_save(c)
    return c


def cfg_save(c):
    write_atomic(CONFIG, json.dumps(c, indent=1))


def parse_time(t):
    m = re.match(r"(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$", t.strip().lower())
    if not m:
        return 9, 0
    h, mi, ap = int(m.group(1)), int(m.group(2) or 0), m.group(3)
    if ap == "pm" and h < 12:
        h += 12
    if ap == "am" and h == 12:
        h = 0
    return min(h, 23), min(mi, 59)


def parse_due(word, tpart, now):
    """'tomorrow' + '9am' -> datetime. Relative words ('in 2h') count from `now`."""
    w = re.sub(r"\s+", " ", word.lower())
    if w.startswith("in "):
        n = int(re.search(r"\d+", w).group())
        unit = re.search(r"[a-z]+$", w).group()[0]
        delta = {"m": timedelta(minutes=n), "h": timedelta(hours=n), "d": timedelta(days=n)}[unit]
        due = now + delta
        if tpart and unit == "d":
            h, mi = parse_time(tpart)
            due = due.replace(hour=h, minute=mi, second=0, microsecond=0)
        return due.replace(microsecond=0)
    h, mi = parse_time(tpart) if tpart else (9, 0)
    base = now.replace(hour=h, minute=mi, second=0, microsecond=0)
    if w == "today":
        due = base
        if not tpart and due <= now:
            due = now           # "today" with no time and 9am already passed: remind right away
    elif w in ("tomorrow", "tmrw"):
        due = base + timedelta(days=1)
    elif w in _DAYS:
        days = (_DAYS.index(w) - now.weekday()) % 7
        due = base + timedelta(days=days)
        if due <= now:
            due += timedelta(days=7)
    else:
        d = datetime.strptime(w, "%Y-%m-%d")
        due = d.replace(hour=h, minute=mi)
    return due


def scan_reminders():
    """Every open to-do that has an @when, as [(key, path, text, token, word, tpart)]."""
    found = []
    for f in vault_notes():
        if f.name.startswith("."):
            continue
        try:
            st = f.stat()
            hit = _rem_cache.get(str(f))
            if not hit or hit[0] != (st.st_mtime, st.st_size):
                items = []
                for line in f.read_text(encoding="utf-8").split("\n"):
                    m = TODO_OPEN.match(line)
                    if not m:
                        continue
                    r = REM_RE.search(m.group(1))
                    if r:
                        text = (m.group(1)[:r.start()] + m.group(1)[r.end():]).strip() or f.stem
                        items.append((text, r.group(0), r.group(1), r.group(2)))
                hit = ((st.st_mtime, st.st_size), items)
                _rem_cache[str(f)] = hit
            for text, token, word, tpart in hit[1]:
                key = hashlib.sha1((rel(f) + "|" + token + "|" + text).encode()).hexdigest()[:16]
                found.append((key, rel(f), text, token, word, tpart))
        except Exception:
            continue
    return found


# ---- plugins: small .js files in ~/Notes/.jot-plugins, and each plugin's saved data ----

# ---- Code workspace: files + terminal (local app only; never exposed on the share link) ----
def _ide_ok(p):
    rp = Path(os.path.expanduser(str(p))).resolve()
    roots = [Path.home().resolve(), ROOT.resolve(), Path("/Volumes")]
    if not any(rp == r or r in rp.parents for r in roots):
        raise ValueError("highhxapp only opens files inside your home folder (or an external drive).")
    return rp


_IDE_SKIP = {".git", "node_modules", "__pycache__", ".venv", "venv", ".DS_Store", ".idea", "dist", "build", ".next", "target"}


def _ide_walk(root, limit=20000):
    n = 0
    for dp, dn, fn in os.walk(root):
        dn[:] = [x for x in dn if x not in _IDE_SKIP]
        for f in fn:
            if f == ".DS_Store":
                continue
            n += 1
            if n > limit:
                return
            yield os.path.join(dp, f)


def _fuzzy(q, s):
    i = 0
    sl = s.lower()
    score = 0
    last = -1
    for ch in q.lower():
        j = sl.find(ch, i)
        if j < 0:
            return None
        score += (j - last) if last >= 0 else j
        last = j
        i = j + 1
    return score + len(s) * 0.05


_TERMS = {}
_TERM_OPEN_LOCK = threading.Lock()


class _Term:
    def __init__(self, cwd, cols, rows, command=None, environment=None):
        import pty, codecs
        self.buf = ""
        self.base = 0
        self.lock = threading.Lock()
        self.alive = True
        shell = shutil.which("bash") or "/bin/bash"
        rc = ROOT / ".jot-inputrc"
        write_atomic(rc, "set enable-bracketed-paste off\nset bell-style none\n")
        env = dict(os.environ if environment is None else environment)
        env.pop("JOT_TOKEN", None)
        env.update(TERM="xterm-256color", PS1="\\[\\e[1;32m\\]\\W\\[\\e[0m\\] \\$ ", INPUTRC=str(rc), LANG=env.get("LANG", "en_US.UTF-8"), CLICOLOR="1", COLUMNS=str(cols), LINES=str(rows))
        extra = ["/opt/homebrew/bin", "/opt/homebrew/sbin", "/usr/local/bin", os.path.expanduser("~/.local/bin"), os.path.expanduser("~/.cargo/bin")]
        env["PATH"] = os.pathsep.join([x for x in env.get("PATH", "/usr/bin:/bin").split(os.pathsep) if x] + [x for x in extra if x not in env.get("PATH", "")])
        command = command or [shell, "--noprofile", "--norc", "-i"]
        pid, fd = pty.fork()
        if pid == 0:
            try:
                os.chdir(cwd)
                os.execvpe(command[0], command, env)
            finally:
                os._exit(1)
        self.pid, self.fd = pid, fd
        self.resize(cols, rows)
        self.dec = codecs.getincrementaldecoder("utf-8")("replace")
        threading.Thread(target=self._read, daemon=True).start()

    def _read(self):
        while True:
            try:
                b = os.read(self.fd, 65536)
            except OSError:
                break
            if not b:
                break
            t = self.dec.decode(b)
            with self.lock:
                self.buf += t
                if len(self.buf) > 600000:
                    cut = len(self.buf) - 400000
                    self.buf = self.buf[cut:]
                    self.base += cut
        self.alive = False

    def resize(self, cols, rows):
        import fcntl, termios, struct
        try:
            fcntl.ioctl(self.fd, termios.TIOCSWINSZ, struct.pack("HHHH", rows, cols, 0, 0))
        except OSError:
            pass

    def out(self, pos):
        with self.lock:
            if pos < self.base:
                pos = self.base
            return self.buf[pos - self.base:], self.base + len(self.buf)

    def close(self):
        try:
            os.kill(self.pid, 9)
            os.waitpid(self.pid, 0)
        except Exception:
            pass
        try:
            os.close(self.fd)
        except Exception:
            pass
        self.alive = False



def _open_terminal(cwd, data, command=None, environment=None):
    cols, rows = int(data.get("cols", 100)), int(data.get("rows", 24))
    if not 5 <= cols <= 500 or not 3 <= rows <= 300:
        raise ValueError("Terminal dimensions are out of range.")
    with _TERM_OPEN_LOCK:
        if len(_TERMS) >= 8:
            raise ValueError("Too many terminals are open")
        terminal = _Term(cwd, cols, rows, command, environment)
        identifier = secrets.token_hex(8)
        _TERMS[identifier] = terminal
    return {"id": identifier}


def _tool_env():
    env = dict(os.environ, GIT_TERMINAL_PROMPT="0", LC_ALL="C.UTF-8", GIT_EDITOR="true")
    env.pop("JOT_TOKEN", None)
    extra = ["/opt/homebrew/bin", "/usr/local/bin", os.path.expanduser("~/.local/bin"), os.path.expanduser("~/.cargo/bin")]
    cur = env.get("PATH", "/usr/bin:/bin")
    env["PATH"] = os.pathsep.join([x for x in cur.split(os.pathsep) if x] + [x for x in extra if x not in cur])
    return env


def _gh_key():
    return "github:" + hashlib.sha256(str(ROOT.resolve()).encode()).hexdigest()


def _gh_configured(c=None):
    settings = (c if c is not None else integ_load()).get("gh", {})
    return bool(settings.get("keychain") or settings.get("token") or os.environ.get("HIGHHX_GITHUB_TOKEN"))


def _gh_token():
    token = os.environ.get("HIGHHX_GITHUB_TOKEN", "")
    if token:
        return token
    settings = integ_load().get("gh", {})
    if settings.get("keychain"):
        return platform_credentials().get(_gh_key()) or settings.get("token", "")
    return settings.get("token", "")


def _git_friendly(err):
    e = err.strip()
    low = e.lower()
    if "could not read username" in low or "authentication failed" in low or "invalid username or password" in low or "terminal prompts disabled" in low or "403" in low and "denied" in low:
        return ("GitHub did not let highhxapp in. Add a GitHub token in Settings → Plugins → GitHub (tick “repo” access), "
                "or use an SSH remote. Then try again.")
    if "permission denied (publickey)" in low:
        return "Your SSH key was not accepted. Add this Mac's key to GitHub, or switch the remote to https:// and add a token in Settings."
    if "please tell me who you are" in low or "unable to auto-detect email" in low or "empty ident name" in low:
        return "NEEDS_IDENTITY"
    if "non-fast-forward" in low or "fetch first" in low or "[rejected]" in low and "behind" in low:
        return "The remote has newer commits. Pull first, then push again."
    if "no upstream" in low or "has no upstream branch" in low:
        return "This branch isn't on the remote yet. Press Push again to publish it."
    if "not a git repository" in low:
        return "This folder isn't a Git project."
    if "conflict" in low and ("merge" in low or "rebase" in low):
        return "There are conflicts. Open the marked files, fix them, then stage and commit."
    if "repository not found" in low or "not found" in low and "remote" in low:
        return "That repository wasn't found. Check the remote address and that your token can see it."
    if "could not resolve host" in low or "unable to access" in low and "resolve" in low:
        return "No internet connection to reach the remote."
    return "\n".join(e.split("\n")[-4:])


def _git(root, args, timeout=30, net=False):
    """Run git. net=True is for push/pull/fetch/clone: adds the saved GitHub token for github.com https remotes and
    makes ssh fail fast instead of waiting for a prompt that nobody can answer."""
    pre = ["-c", "core.quotepath=off"]
    env = _tool_env()
    if net:
        tok = _gh_token()
        if tok:
            b = base64.b64encode(("x-access-token:" + tok).encode()).decode()
            index = int(env.get("GIT_CONFIG_COUNT", "0"))
            env[f"GIT_CONFIG_KEY_{index}"] = "http.https://github.com/.extraheader"
            env[f"GIT_CONFIG_VALUE_{index}"] = "AUTHORIZATION: basic " + b
            env["GIT_CONFIG_COUNT"] = str(index + 1)
        env["GIT_SSH_COMMAND"] = "ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ConnectTimeout=15"
    cmd = ["git"] + pre + (["-C", str(root)] if root else []) + args
    try:
        p = subprocess.run(cmd, capture_output=True, timeout=timeout, env=env)
    except FileNotFoundError:
        raise ValueError("Git is not installed on this Mac yet. Open the terminal and type: git --version")
    except subprocess.TimeoutExpired:
        raise ValueError("Git took too long (slow network, or it was asking for a password). Try again, or use the terminal.")
    return p.returncode, p.stdout.decode("utf-8", "replace"), p.stderr.decode("utf-8", "replace")


def _git_top(root):
    rc, out, _ = _git(root, ["rev-parse", "--show-toplevel"])
    return out.strip() if rc == 0 else ""


def _git_act(path, d):
    root = _ide_ok(d.get("root") or "~")
    if not root.is_dir():
        raise ValueError("Not a folder")
    if path == "/api/git_init":
        rc, _, err = _git(root, ["init"])
        if rc:
            raise ValueError(err.strip() or "git init failed")
        return {"ok": True}
    top = _git_top(root)
    if not top:
        return {"repo": False}
    if path == "/api/git_repository_host":
        remote = d.get("remote", "origin")
        if not isinstance(remote, str) or not re.fullmatch(r"[A-Za-z0-9_.][A-Za-z0-9_.-]{0,39}", remote):
            raise ValueError("Choose an existing GitHub remote.")
        code, output, _ = _git(top, ["remote", "get-url", remote])
        repository = github_repository(output) if code == 0 else None
        return GitHubWorkspace(repository, _gh_token()).action(d)
    if path == "/api/git_workspace":
        return GitWorkspace(top, _git, _git_friendly).action(d)
    if path == "/api/git_status":
        rc, out, err = _git(root, ["status", "--porcelain=v1", "-b", "-z", "-uall"])
        if rc:
            raise ValueError(_git_friendly(err or out))
        head, files = status_records(out)
        br, ahead, behind, up = "", 0, 0, ""
        if head:
            h = head[3:]
            m = re.search(r"\[(.*)\]$", h)
            if m:
                a = re.search(r"ahead (\d+)", m.group(1))
                b = re.search(r"behind (\d+)", m.group(1))
                ahead = int(a.group(1)) if a else 0
                behind = int(b.group(1)) if b else 0
                h = h[: m.start()].strip()
            if "..." in h:
                br, up = h.split("...", 1)
            else:
                br = h.replace("No commits yet on ", "").replace("Initial commit on ", "")
        _, rem, _ = _git(top, ["remote", "-v"])
        remotes = {}
        for ln in rem.split("\n"):
            m = re.match(r"(\S+)\s+(\S+)\s+\(fetch\)", ln)
            if m:
                remotes[m.group(1)] = m.group(2)
        _, stc, _ = _git(top, ["stash", "list"])
        return {"repo": True, "top": top, "branch": br, "up": up, "ahead": ahead, "behind": behind, "files": files[:2000],
                "remotes": remotes, "stashes": len([x for x in stc.split("\n") if x.strip()]), "gh": _gh_configured()}
    if path == "/api/git_diff":
        p = GitWorkspace(top, _git, _git_friendly).file(d.get("path"), allow_link=not d.get("untracked"))
        if d.get("untracked"):
            rc, out, _ = _git(top, ["diff", "--no-index", "--", "/dev/null", p])
        else:
            rc, out, _ = _git(top, ["--literal-pathspecs", "diff"] + (["--cached"] if d.get("staged") else []) + ["--", p])
        return {"diff": out[:400000]}
    if path == "/api/git_hunks":
        rel = GitWorkspace(top, _git, _git_friendly).file(d.get("path"))
        rc, out, _ = _git(top, ["--literal-pathspecs", "ls-files", "--error-unmatch", "--", rel])
        marks = []
        if rc != 0:
            try:
                with Path(top, rel).open(encoding="utf-8", errors="replace") as source:
                    from itertools import islice
                    n = sum(1 for _ in islice(source, 5000))
            except OSError:
                n = 0
            return {"marks": [[i, "add"] for i in range(1, n + 1)][:5000], "untracked": True}
        rc, out, _ = _git(top, ["--literal-pathspecs", "diff", "-U0", "HEAD", "--", rel])
        for m in re.finditer(r"^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@", out, re.M):
            ob = int(m.group(2)) if m.group(2) is not None else 1
            c = int(m.group(3))
            dn = int(m.group(4)) if m.group(4) is not None else 1
            if dn == 0:
                marks.append([max(c, 1), "del"])
            else:
                k = "add" if ob == 0 else "mod"
                marks += [[c + i, k] for i in range(dn)]
        return {"marks": marks[:5000]}
    if path == "/api/git_branches":
        rc, out, _ = _git(top, ["branch", "--format=%(refname:short)"])
        return {"branches": [b for b in out.split("\n") if b.strip()]}
    if path == "/api/git_log":
        rc, out, _ = _git(top, ["log", "-n", "30", "--pretty=format:%h\x1f%an\x1f%ar\x1f%s"])
        return {"log": [x.split("\x1f") for x in out.split("\n") if x]}
    if path == "/api/git_do":
        op = str(d.get("op", ""))
        ps = [str(x) for x in d.get("paths", [])][:500]
        if op in {"stage", "unstage"}:
            files = GitWorkspace(top, _git, _git_friendly)
            ps = [files.file(filename, allow_link=True) for filename in ps]
            if not ps:
                raise ValueError("Select at least one working-tree file.")
        if op == "stage":
            args = ["--literal-pathspecs", "add", "--"] + ps
        elif op == "stage_all":
            args = ["add", "-A"]
        elif op == "unstage":
            args = ["--literal-pathspecs", "restore", "--staged", "--"] + ps
        elif op == "unstage_all":
            args = ["restore", "--staged", "."]
        elif op == "discard":
            GitWorkspace.confirm(d)
            ps = [GitWorkspace(top, _git, _git_friendly).file(p, allow_link=True) for p in ps]
            tracked = [p for p in ps if _git(top, ["--literal-pathspecs", "ls-files", "--error-unmatch", "--", p])[0] == 0]
            for p in ps:
                if p not in tracked:
                    Path(top, p).unlink(missing_ok=True)
            if not tracked:
                return {"ok": True, "out": ""}
            args = ["--literal-pathspecs", "restore", "--source=HEAD", "--staged", "--worktree", "--"] + tracked
        elif op == "commit":
            msg = str(d.get("msg", "")).strip()
            if not msg:
                raise ValueError("Write a commit message first")
            args = ["commit", "-m", msg] + (["-a"] if d.get("all") else [])
        elif op == "push":
            rc, out, _ = _git(top, ["rev-parse", "--abbrev-ref", "@{u}"])
            _, rem, _ = _git(top, ["remote"])
            rems = [x for x in rem.split() if x]
            if not rems:
                raise ValueError("NO_REMOTE")
            args = ["push"] if rc == 0 else ["push", "-u", "origin" if "origin" in rems else rems[0], "HEAD"]
        elif op == "pull":
            if d.get("rebase"):
                GitWorkspace.confirm(d)
            args = ["pull", "--rebase"] if d.get("rebase") else ["pull", "--ff-only"]
        elif op == "fetch":
            args = ["fetch", "--all", "--prune"]
        elif op == "sync":
            r1 = _git(top, ["pull", "--ff-only"], 90, net=True)
            if r1[0]:
                raise ValueError(_git_friendly(r1[2] or r1[1]))
            rc, out, _ = _git(top, ["rev-parse", "--abbrev-ref", "@{u}"])
            if rc:
                raise ValueError("NO_REMOTE" if not _git(top, ["remote"])[1].strip() else "This branch isn't on the remote yet. Press Push to publish it.")
            args = ["push"]
        elif op == "stash":
            args = ["stash", "push", "-u", "-m", str(d.get("msg") or "highhxapp stash")]
        elif op == "stash_pop":
            args = ["stash", "pop"]
        elif op == "undo_commit":
            GitWorkspace.confirm(d)
            args = ["reset", "--soft", "HEAD~1"]
        elif op == "amend":
            GitWorkspace.confirm(d)
            msg = str(d.get("msg", "")).strip()
            args = ["commit", "--amend"] + (["-m", msg] if msg else ["--no-edit"])
        elif op == "branch_delete":
            GitWorkspace.confirm(d)
            b = str(d.get("branch", ""))
            if b.startswith("-") or not re.fullmatch(r"[\w./-]{1,100}", b):
                raise ValueError("Bad branch name")
            args = ["branch", "-D" if d.get("force") else "-d", "--", b]
        elif op == "remote_set":
            name = str(d.get("name") or "origin"); url = str(d.get("url", "")).strip()
            if not re.fullmatch(r"[\w.-]{1,40}", name) or not re.fullmatch(r"(https://|http://|ssh://|file://|git@)[^\s'\"`$;&|<>]{3,300}", url):
                raise ValueError("That doesn't look like a Git address. Example: https://github.com/you/project.git")
            has = _git(top, ["remote", "get-url", name])[0] == 0
            args = ["remote", "set-url" if has else "add", name, url]
        elif op == "remote_remove":
            args = ["remote", "remove", str(d.get("name", ""))]
        elif op in ("checkout", "branch_new"):
            branch = str(d.get("branch", ""))
            if branch.startswith("-") or not re.fullmatch(r"[\w./-]{1,100}", branch):
                raise ValueError("Choose a valid branch name.")
            args = ["switch", "--", branch] if op == "checkout" else ["switch", "-c", branch]
        else:
            raise ValueError("Unknown git action")
        net = op in ("push", "pull", "fetch", "sync")
        rc, out, err = _git(top, args, 120 if net else 30, net=net)
        if rc:
            if op in {"unstage", "unstage_all"} and _git(top, ["rev-parse", "--verify", "HEAD"])[0]:
                paths = ps if op == "unstage" else ["."]
                rc, out, err = _git(top, ["--literal-pathspecs", "rm", "-r", "--cached", "-q", "--ignore-unmatch", "--", *paths])
                if rc == 0:
                    return {"ok": True, "out": ""}
            raise ValueError(_git_friendly(err or out or "Git said no"))
        return {"ok": True, "out": (out + err).strip()[-600:]}
    if path == "/api/git_ident":
        n = _git(top, ["config", "user.name"])[1].strip()
        e = _git(top, ["config", "user.email"])[1].strip()
        if d.get("set"):
            nn, ee = str(d.get("name", "")).strip(), str(d.get("email", "")).strip()
            if not nn or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", ee):
                raise ValueError("Enter your name and a valid email.")
            for k, v in (("user.name", nn), ("user.email", ee)):
                rc, _, er = _git(top, ["config", "--global", k, v])
                if rc:
                    raise ValueError(er.strip() or "Couldn't save")
            return {"ok": True, "name": nn, "email": ee}
        return {"name": n, "email": e}
    if path == "/api/git_publish":
        name = str(d.get("name", "")).strip()
        if not re.fullmatch(r"[A-Za-z0-9._-]{1,100}", name):
            raise ValueError("Repository name: letters, numbers, dot, dash, underscore.")
        tok = _gh_token()
        if not tok:
            raise ValueError("NEEDS_TOKEN")
        import urllib.request, urllib.error
        base = os.environ.get("JOT_GH_TEST") or "https://api.github.com"
        body = json.dumps({"name": name, "private": bool(d.get("private", True)), "description": str(d.get("desc", ""))[:300]}).encode()
        rq = urllib.request.Request(base + "/user/repos", body, {"Authorization": "Bearer " + tok, "Accept": "application/vnd.github+json", "User-Agent": "highhxapp", "Content-Type": "application/json"})
        try:
            with urllib.request.urlopen(rq, timeout=25) as r:
                info = json.loads(r.read().decode())
        except urllib.error.HTTPError as ex:
            msg = ""
            try:
                msg = json.loads(ex.read().decode()).get("message", "")
            except Exception:
                pass
            if ex.code == 422:
                raise ValueError("You already have a repository called “%s” on GitHub. Pick another name, or add it as the remote instead." % name)
            if ex.code in (401, 403):
                raise ValueError("GitHub refused the token (%s). Make a new one with “repo” access in Settings → Plugins → GitHub." % (msg or ex.code))
            raise ValueError("GitHub said: " + (msg or str(ex.code)))
        except OSError:
            raise ValueError("Couldn't reach GitHub. Check your internet connection.")
        url = info.get("clone_url") or ""
        if not url.startswith(("https://", "http://") + (("file://",) if os.environ.get("JOT_GH_TEST") else ())):
            raise ValueError("GitHub gave an unexpected answer.")
        if _git(top, ["remote", "get-url", "origin"])[0] == 0:
            _git(top, ["remote", "set-url", "origin", url])
        else:
            _git(top, ["remote", "add", "origin", url])
        if _git(top, ["rev-parse", "HEAD"])[0] != 0:
            raise ValueError("Created %s on GitHub. Make your first commit, then press Push." % url)
        rc, out, err = _git(top, ["push", "-u", "origin", "HEAD"], 120, net=True)
        if rc:
            raise ValueError("Created %s but pushing failed: %s" % (url, _git_friendly(err or out)))
        return {"ok": True, "url": info.get("html_url") or url}
    raise ValueError("Unknown request")


def git_clone(d):
    url = str(d.get("url", "")).strip()
    if not re.fullmatch(r"(https://|ssh://|file://|git@)[^\s'\"`$;&|<>]{3,300}", url):
        raise ValueError("That doesn't look like a Git address. Example: https://github.com/you/project.git")
    parent = _ide_ok(d.get("parent") or "~")
    if not parent.is_dir():
        raise ValueError("Choose a folder to put it in.")
    nm = re.sub(r"\.git$", "", url.rstrip("/").split("/")[-1].split(":")[-1]) or "project"
    nm = re.sub(r"[^\w.-]", "_", nm)[:80]
    dest = parent / nm
    if dest.exists():
        raise ValueError("“%s” already exists in that folder." % nm)
    rc, out, err = _git(None, ["clone", "--", url, str(dest)], 300, net=True)
    if rc:
        raise ValueError(_git_friendly(err or out))
    return {"ok": True, "path": str(dest)}


def _proj_tasks(root):
    t = []
    pj = root / "package.json"
    if pj.is_file():
        try:
            sc = json.loads(pj.read_text(encoding="utf-8")).get("scripts", {})
        except Exception:
            sc = {}
        pm = "pnpm" if (root / "pnpm-lock.yaml").exists() else "yarn" if (root / "yarn.lock").exists() else "bun" if (root / "bun.lockb").exists() else "npm"
        if not (root / "node_modules").exists():
            t.append({"label": "%s install" % pm, "cmd": "%s install" % pm})
        for k in list(sc)[:25]:
            t.append({"label": "%s run %s" % (pm, k), "cmd": "%s run %s" % (pm, k), "sub": sc[k][:60]})
    mk = root / "Makefile"
    if mk.is_file():
        try:
            for m in re.finditer(r"^([A-Za-z][\w.-]*):(?!=)", mk.read_text(encoding="utf-8", errors="replace"), re.M):
                if m.group(1) not in ("PHONY",) and len([x for x in t if x["cmd"].startswith("make ")]) < 12:
                    t.append({"label": "make " + m.group(1), "cmd": "make " + m.group(1)})
        except OSError:
            pass
    if (root / "pyproject.toml").exists() or (root / "pytest.ini").exists() or (root / "tests").is_dir() or (root / "test").is_dir():
        t.append({"label": "pytest", "cmd": "python3 -m pytest"})
    if (root / "requirements.txt").exists():
        t.append({"label": "pip install -r requirements.txt", "cmd": "python3 -m pip install -r requirements.txt"})
    if (root / "manage.py").exists():
        t.append({"label": "Django: runserver", "cmd": "python3 manage.py runserver"})
    if (root / "Cargo.toml").exists():
        t += [{"label": "cargo run", "cmd": "cargo run"}, {"label": "cargo build", "cmd": "cargo build"}, {"label": "cargo test", "cmd": "cargo test"}]
    if (root / "go.mod").exists():
        t += [{"label": "go run .", "cmd": "go run ."}, {"label": "go test ./...", "cmd": "go test ./..."}, {"label": "go build", "cmd": "go build ./..."}]
    if (root / "Package.swift").exists():
        t += [{"label": "swift run", "cmd": "swift run"}, {"label": "swift test", "cmd": "swift test"}]
    if (root / "docker-compose.yml").exists() or (root / "compose.yaml").exists():
        t.append({"label": "docker compose up", "cmd": "docker compose up"})
    if (root / "index.html").exists():
        t.append({"label": "Serve this folder (port 8000)", "cmd": "python3 -m http.server 8000"})
    return t


def _lint(ext, text):
    ext = ext.lower().lstrip(".")
    if len(text) > 400000 or ext not in ("py", "js", "mjs", "cjs", "json", "sh", "bash", "zsh", "php", "rb", "go"):
        return []
    out = []
    suffix = "." + ext
    if ext == "json":
        try:
            json.loads(text)
        except json.JSONDecodeError as e:
            out.append({"l": e.lineno, "c": e.colno, "m": e.msg, "s": "error"})
        return out
    if ext == "py":
        try:
            compile(text, "<file>", "exec", dont_inherit=True)
        except SyntaxError as e:
            out.append({"l": e.lineno or 1, "c": e.offset or 1, "m": e.msg, "s": "error"})
            return out
        except Exception:
            pass
    with tempfile.TemporaryDirectory() as td:
        f = Path(td) / ("lint" + suffix)
        f.write_text(text, encoding="utf-8")
        env = _tool_env()
        def run(cmd):
            try:
                return subprocess.run(cmd, capture_output=True, timeout=8, cwd=td, env=env)
            except Exception:
                return None
        if ext == "py":
            p = run([sys.executable, "-m", "pyflakes", str(f)])
            if p and p.returncode and b"No module named" not in p.stderr:
                for m in re.finditer(r"lint\.py:(\d+):(?:(\d+):?)? (.*)", p.stdout.decode("utf-8", "replace")):
                    out.append({"l": int(m.group(1)), "c": int(m.group(2) or 1), "m": m.group(3), "s": "warning", "src": "pyflakes"})
        elif ext in ("js", "mjs", "cjs"):
            p = run(["node", "--check", str(f)])
            if p and p.returncode:
                e = p.stderr.decode("utf-8", "replace")
                m = re.search(r"lint\.\w+:(\d+)", e)
                msg = re.search(r"(SyntaxError: .*)", e)
                if m:
                    out.append({"l": int(m.group(1)), "c": 1, "m": (msg.group(1) if msg else "Syntax error"), "s": "error"})
        elif ext in ("sh", "bash", "zsh"):
            p = run(["bash", "-n", str(f)])
            if p and p.returncode:
                for m in re.finditer(r"line (\d+): (.*)", p.stderr.decode("utf-8", "replace")):
                    out.append({"l": int(m.group(1)), "c": 1, "m": m.group(2), "s": "error"})
                    break
        elif ext == "php":
            p = run(["php", "-l", str(f)])
            if p and p.returncode:
                m = re.search(r"(?:Parse|Fatal) error: (.*) in .* on line (\d+)", p.stdout.decode("utf-8", "replace") + p.stderr.decode("utf-8", "replace"))
                if m:
                    out.append({"l": int(m.group(2)), "c": 1, "m": m.group(1), "s": "error"})
        elif ext == "rb":
            p = run(["ruby", "-c", str(f)])
            if p and p.returncode:
                m = re.search(r"lint\.rb:(\d+): (.*)", p.stderr.decode("utf-8", "replace"))
                if m:
                    out.append({"l": int(m.group(1)), "c": 1, "m": m.group(2), "s": "error"})
        elif ext == "go":
            p = run(["gofmt", "-e", str(f)])
            if p and p.returncode:
                for m in re.finditer(r"lint\.go:(\d+):(\d+): (.*)", p.stderr.decode("utf-8", "replace")):
                    out.append({"l": int(m.group(1)), "c": int(m.group(2)), "m": m.group(3), "s": "error"})
                    break
    return out[:50]


def ide_act(path, d):
    if path == "/api/fs_ls":
        p = _ide_ok(d.get("path") or "~")
        if not p.is_dir():
            raise ValueError("That is not a folder")
        out = []
        for e in sorted(os.scandir(p), key=lambda e: (not e.is_dir(follow_symlinks=False), e.name.lower()))[:3000]:
            if e.name in (".DS_Store", ".git"):
                continue
            try:
                out.append({"n": e.name, "d": e.is_dir()})
            except OSError:
                pass
        return {"path": str(p), "items": out}
    if path == "/api/fs_read":
        p = _ide_ok(d.get("path"))
        if not p.is_file():
            raise ValueError("File not found")
        if p.stat().st_size > 2 * 1024 * 1024:
            raise ValueError("That file is too large to edit here (limit 2 MB).")
        b = p.read_bytes()
        if b"\0" in b[:8192]:
            raise ValueError("This looks like a binary file (image, app, zip…), so it cannot be edited as text.")
        return {"path": str(p), "text": b.decode("utf-8", "replace")}
    if path == "/api/fs_write":
        p = _ide_ok(d.get("path"))
        txt = str(d.get("text", ""))
        if len(txt) > 4 * 1024 * 1024:
            raise ValueError("Too large")
        with open(p, "w", encoding="utf-8", newline="") as f:
            f.write(txt)
        if p.suffix == ".js" and p.parent == PLUG_DIR.resolve():
            plugin_trust_set(p.name, txt)
        return {"ok": True}
    if path == "/api/fs_new":
        p = _ide_ok(d.get("path"))
        if p.exists():
            raise ValueError("That name is already used")
        if d.get("dir"):
            p.mkdir(parents=True)
        else:
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_text("", encoding="utf-8")
        return {"ok": True, "path": str(p)}
    if path == "/api/fs_mv":
        a, b = _ide_ok(d.get("from")), _ide_ok(d.get("to"))
        if b.exists():
            raise ValueError("That name is already used")
        os.replace(a, b)
        return {"ok": True}
    if path == "/api/fs_rm":
        p = _ide_ok(d.get("path"))
        if p == Path.home().resolve() or p == ROOT.resolve():
            raise ValueError("Not that one")
        tr = Path.home() / ".Trash"
        if sys.platform == "darwin" and tr.is_dir():
            dest = tr / p.name
            i = 2
            while dest.exists():
                dest = tr / ("%s %d%s" % (p.stem, i, p.suffix))
                i += 1
            shutil.move(str(p), str(dest))
        elif p.is_dir():
            shutil.rmtree(p)
        else:
            p.unlink()
        return {"ok": True}
    if path == "/api/fs_find":
        root = _ide_ok(d.get("root") or "~")
        q = str(d.get("q", "")).strip()
        res = []
        for f in _ide_walk(root):
            rel = os.path.relpath(f, root)
            sc = _fuzzy(q, rel) if q else len(rel)
            if sc is not None:
                res.append((sc, rel))
        res.sort()
        return {"files": [r for _, r in res[:40]]}
    if path in ("/api/fs_grep", "/api/fs_replace"):
        root = _ide_ok(d.get("root") or "~")
        q = str(d.get("q", ""))
        if len(q) < 1:
            return {"hits": []}
        pat = q if d.get("re") else re.escape(q)
        if d.get("word"):
            pat = r"\b(?:" + pat + r")\b"
        try:
            rx = re.compile(pat, 0 if d.get("case") else re.I)
        except re.error as e:
            raise ValueError("That search pattern is not valid: %s" % e)
        hits, files, total = [], 0, 0
        rep = path == "/api/fs_replace"
        r_txt = str(d.get("r", ""))
        only = set(d.get("files") or [])
        for f in _ide_walk(root, 8000):
            try:
                if os.path.getsize(f) > 1024 * 1024:
                    continue
                with open(f, "rb") as fh:
                    raw = fh.read()
                if b"\0" in raw[:4096]:
                    continue
                txt = raw.decode("utf-8")
            except (OSError, UnicodeDecodeError):
                continue
            rel = os.path.relpath(f, root)
            if rep:
                if only and rel not in only:
                    continue
                new, n = rx.subn((lambda m: r_txt) if not d.get("re") else r_txt, txt)
                if n:
                    with open(f, "w", encoding="utf-8", newline="") as fh:
                        fh.write(new)
                    files += 1
                    total += n
                continue
            if rx.search(txt):
                for i, line in enumerate(txt.split("\n"), 1):
                    if rx.search(line):
                        hits.append({"f": rel, "l": i, "t": line.strip()[:200]})
                        if len(hits) >= 300:
                            return {"hits": hits, "more": True}
        if rep:
            return {"files": files, "count": total}
        return {"hits": hits}
    if path.startswith("/api/git_"):
        return _git_act(path, d)
    if path == "/api/proj_tasks":
        return {"tasks": _proj_tasks(_ide_ok(d.get("root") or "~"))}
    if path == "/api/lint":
        return {"diags": _lint(str(d.get("ext", "")), str(d.get("text", "")))}
    if path == "/api/fs_pick":
        directory = DESKTOP.choose_folder()
        return {"path": str(_ide_ok(directory)) if directory else ""}
    if path == "/api/term_open":
        cwd = _ide_ok(d.get("cwd") or "~")
        if not cwd.is_dir():
            cwd = cwd.parent
        return _open_terminal(str(cwd), d)
    t = _TERMS.get(str(d.get("id", "")))
    if path == "/api/term_close":
        if t:
            t.close()
            _TERMS.pop(str(d.get("id")), None)
        return {"ok": True}
    if not t:
        raise ValueError("This terminal has ended. Open a new one.")
    if path == "/api/term_in":
        data = str(d.get("data", ""))[:20000]
        try:
            os.write(t.fd, data.encode("utf-8"))
        except OSError:
            pass
        return {"ok": True}
    if path == "/api/term_resize":
        t.resize(int(d.get("cols", 100)), int(d.get("rows", 24)))
        return {"ok": True}
    if path == "/api/term_out":
        data, pos = t.out(int(d.get("pos", 0)))
        return {"data": data, "pos": pos, "alive": t.alive}
    raise ValueError("Unknown request")

PLUG_DIR = ROOT / ".jot-plugins"
PDATA = ROOT / ".jot-plugin-data"
PLUG_OFF = ROOT / ".jot-plugins.json"
PLUG_EXAMPLE = """// A highhxapp plugin. Save it, then press Reload in Settings -> Plugins.
Jot.plugin({
  id: "hello",
  name: "Hello",
  desc: "Adds a /hello command and a button that counts the words in your note.",
  slash: [{ l: "Hello", s: "👋", ins: "Hello from my plugin!" }],
  buttons: [{ title: "Count words", icon: "123", onClick() {
    const n = Jot.text().trim().split(/\\s+/).filter(Boolean).length;
    Jot.toast(n + " words in this note");
  } }],
  onSave(note) { /* runs every time a note is saved */ },
});
"""


PLUG_TRUST = ROOT / ".jot-plugin-trust.json"


def _sha(txt):
    return hashlib.sha256(txt.encode("utf-8")).hexdigest()


def plugin_revoke(fn):
    document = _jload(PLUG_TRUST, {})
    if fn in document.get("ok", {}):
        del document["ok"][fn]
        write_atomic(PLUG_TRUST, json.dumps(document))


def plugin_trust_set(fn, src):
    d = _jload(PLUG_TRUST, {})
    d.setdefault("ok", {})[fn] = _sha(src)
    write_atomic(PLUG_TRUST, json.dumps(d))


def plugins_list():
    out = []
    ok = _jload(PLUG_TRUST, {}).get("ok", {})
    if PLUG_DIR.is_dir():
        for f in sorted(PLUG_DIR.glob("*.js"))[:60]:
            try:
                src = f.read_text(encoding="utf-8")[:300000]
                sha = _sha(src)
                out.append({"file": f.name, "src": src, "sha": sha, "trusted": ok.get(f.name) == sha})
            except Exception:
                pass
    return {"user": out, "off": _jload(PLUG_OFF, {}).get("off", []), "dir": str(PLUG_DIR)}



# ---- feedback ("Report a problem") and opt-in usage counts ----
USAGE_FILE = CONFIG.parent / "usage.json"
USAGE_LOCK = threading.Lock()


def _usage_load():
    try:
        j = json.loads(USAGE_FILE.read_text(encoding="utf-8"))
        if isinstance(j.get("counts"), dict):
            return j
    except Exception:
        pass
    return {"since": datetime.now().strftime("%Y-%m-%d"), "counts": {}, "last_sent": 0}


def usage_hit(k):
    k = str(k)[:32]
    if not re.fullmatch(r"[a-z0-9_.-]{1,32}", k) or not cfg_load().get("usage_on"):
        return
    with USAGE_LOCK:
        u = _usage_load()
        if k in u["counts"] or len(u["counts"]) < 80:
            u["counts"][k] = u["counts"].get(k, 0) + 1
            write_atomic(USAGE_FILE, json.dumps(u))


def usage_payload():
    import platform
    u = _usage_load()
    return {"type": "usage", "app": "highhxapp", "version": VERSION, "os": "macOS " + (platform.mac_ver()[0] or "?"),
            "since": u["since"], "counts": u["counts"]}


def usage_clear():
    with USAGE_LOCK:
        try:
            USAGE_FILE.unlink()
        except Exception:
            pass


def _post_json(url, obj):
    import urllib.request
    if not str(url).startswith("https://"):
        raise ValueError("The feedback address must start with https://")
    rq = urllib.request.Request(url, json.dumps(obj).encode("utf-8"), {"Content-Type": "application/json", "User-Agent": "highhxapp/" + VERSION})
    with urllib.request.urlopen(rq, timeout=15) as r:
        r.read(2000)


def feedback_payload(d):
    kind = d.get("kind") if d.get("kind") in ("problem", "idea", "praise") else "problem"
    msg = str(d.get("message", "")).strip()[:4000]
    if not msg:
        raise ValueError("Write a few words about what happened.")
    p = {"type": "feedback", "app": "highhxapp", "version": VERSION, "build": BUILD, "kind": kind, "message": msg}
    em = str(d.get("email", "")).strip()[:120]
    if em:
        if not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", em):
            raise ValueError("That email address doesn't look right.")
        p["email"] = em
    if d.get("include_diag"):
        p["diagnostics"] = diagnostics_text()
    return p


def feedback_send(d):
    p = feedback_payload(d)
    if not FEEDBACK_URL:
        raise ValueError("NO_ENDPOINT")
    try:
        _post_json(FEEDBACK_URL, p)
    except ValueError:
        raise
    except Exception as e:
        raise ValueError("Could not send it (%s). Check your internet and try again." % type(e).__name__)
    return {"ok": True}


def usage_loop():
    time.sleep(120)
    while True:
        try:
            if FEEDBACK_URL and cfg_load().get("usage_on"):
                with USAGE_LOCK:
                    u = _usage_load()
                if u["counts"] and time.time() - u.get("last_sent", 0) > 7 * 86400:
                    _post_json(FEEDBACK_URL, usage_payload())
                    with USAGE_LOCK:
                        write_atomic(USAGE_FILE, json.dumps({"since": datetime.now().strftime("%Y-%m-%d"), "counts": {}, "last_sent": time.time()}))
        except Exception as e:
            diag_log("usage", e)
        time.sleep(3600)


# ---- backups, diagnostics, updates (release features) ----
import collections as _col
DIAG = _col.deque(maxlen=40)
BACKUP_DIR = Path(os.environ.get("JOT_BACKUP_DIR") or (Path.home() / "Library" / "Application Support" / "highhxapp" / "Backups"))
try:   # the app used to be called Jot: carry its backups over
    _old_bk = Path.home() / "Library" / "Application Support" / "Jot"
    if not os.environ.get("JOT_BACKUP_DIR") and _old_bk.is_dir() and not BACKUP_DIR.parent.exists():
        _old_bk.rename(BACKUP_DIR.parent)
except OSError:
    pass
_NO_BACKUP = {".jot-integrations.json", ".jot-clipkey", ".jot-plugin-trust.json", ".highhx-search-v1.sqlite3",
              ".highhx-search-v1.sqlite3-journal"}


def diag_log(where, e):
    credentials = [TOKEN, *(os.environ.get(name,"") for name in
                   ("HIGHHX_GITHUB_TOKEN","HIGHHX_SYNC_SECRET","HIGHHX_SYNC_KEY","HIGHHX_MOBILE_TOKEN","HIGHHX_PEER_TOKEN"))]
    DIAG.append("%s %s: %s: %s" % (datetime.now().strftime("%H:%M:%S"), redact(where,credentials), type(e).__name__, redact(e,credentials)))


def _tilde(s):
    return str(s).replace(str(Path.home()), "~")


def backup_now(reason="manual"):
    clean = re.sub(r"[^a-z-]", "", reason) or "manual"
    return VaultBackup(ROOT, BACKUP_DIR, _NO_BACKUP).create(clean)


def backups_list():
    out = []
    if BACKUP_DIR.is_dir():
        for f in sorted(BACKUP_DIR.glob("jot-*.zip"), reverse=True)[:30]:
            st = f.stat()
            out.append({"name": f.name, "size": st.st_size, "t": st.st_mtime})
    return {"dir": _tilde(BACKUP_DIR), "items": out}


def backup_restore(name):
    return VaultBackup(ROOT, BACKUP_DIR, _NO_BACKUP).restore(name)


def backup_loop():
    ver = ROOT / ".jot-version"
    try:
        if not any(ROOT.glob("*/*.md")) and not any(ROOT.glob("*.md")):
            pass
        elif ver.exists() and ver.read_text().strip() != BUILD:
            backup_now("before-update")
        ver.write_text(BUILD)
    except Exception as e:
        diag_log("backup", e)
    while True:
        try:
            ds = sorted(BACKUP_DIR.glob("jot-*-daily.zip")) if BACKUP_DIR.is_dir() else []
            if (not ds or time.time() - ds[-1].stat().st_mtime > 20 * 3600) and (any(ROOT.glob("*/*.md")) or any(ROOT.glob("*.md"))):
                backup_now("daily")
        except Exception as e:
            diag_log("backup", e)
        time.sleep(3600)


def _vt(v):
    return tuple(int(x) for x in re.findall(r"\d+", str(v))[:3]) + (0,) * (3 - len(re.findall(r"\d+", str(v))[:3]))


def _signed_release():
    manifest = os.environ.get("HIGHHX_UPDATE_MANIFEST","")
    key_file = os.environ.get("HIGHHX_UPDATE_VERIFY_KEY","")
    bundle = _app_bundle()
    pinned = bundle / "Contents/Resources/update-publisher.pem" if bundle else None
    if not key_file and pinned and pinned.is_file():
        key_file = str(pinned)
    if manifest and key_file:
        return SignedRelease(manifest,Path(key_file).read_text(encoding="ascii"))
    return None


def update_check():
    if os.environ.get("HIGHHX_NATIVE_UPDATER") in ("direct","store"):
        return {"enabled":False,"native":os.environ["HIGHHX_NATIVE_UPDATER"]}
    import urllib.request
    signed = _signed_release()
    if signed:
        release = signed.fetch()
        b = _app_bundle()
        can = bool(b and release["target"] and _team_id(b) and os.access(str(b.parent),os.W_OK))
        return {"enabled":True,"version":VERSION,"latest":release["version"],"newer":_vt(release["version"])>_vt(VERSION),
                "url":signed.url,"notes":str(release.get("notes",""))[:3000],"canInstall":can,"signed":True,
                "canRollback":bool(b and list(b.parent.glob(b.name+".previous-*")))}
    test = os.environ.get("JOT_UPDATE_TEST")
    site = SITE.rstrip("/")
    if not REPO and not site and not test:
        return {"enabled": False, "version": VERSION}
    if site and not REPO and not test:
        # own website: <site>/latest.json = {"version","notes","zip","sha256"}
        if not site.startswith("https://"):
            return {"enabled": False, "version": VERSION}
        rq = urllib.request.Request(site + "/latest.json", headers={"User-Agent": "highhxapp/" + VERSION})
        try:
            with urllib.request.urlopen(rq, timeout=6) as r:
                j = json.loads(r.read(200000).decode())
        except Exception as e:
            raise ValueError("Could not reach the update server (%s). Try again later." % type(e).__name__)
        tag = str(j.get("version", "")).lstrip("v")
        asset = str(j.get("zip", ""))
        if asset and not asset.startswith("http"):
            asset = site + "/" + asset.lstrip("/")
        sha = re.sub(r"[^0-9a-fA-F]", "", str(j.get("sha256", "")))
        b = _app_bundle()
        can = False
        return {"enabled": True, "version": VERSION, "latest": tag, "newer": _vt(tag) > _vt(VERSION), "url": site, "notes": str(j.get("notes", ""))[:3000],
                "canInstall": can, "_asset": asset, "_sha": "sha:" + sha}
    base = test or "https://api.github.com"
    rq = urllib.request.Request(base + "/repos/%s/releases/latest" % (REPO or "x/y"), headers={"User-Agent": "highhxapp/" + VERSION, "Accept": "application/vnd.github+json"})
    try:
        with urllib.request.urlopen(rq, timeout=6) as r:
            j = json.loads(r.read().decode())
    except Exception as e:
        raise ValueError("Could not reach the update server (%s). Try again later." % type(e).__name__)
    tag = str(j.get("tag_name", "")).lstrip("v")
    asset, shaurl = "", ""
    for a in j.get("assets") or []:
        nm = str(a.get("name", ""))
        if nm.endswith(".app.zip"):
            asset = str(a.get("browser_download_url", ""))
        elif nm.endswith(".app.zip.sha256"):
            shaurl = str(a.get("browser_download_url", ""))
    b = _app_bundle()
    can = bool(test and b and asset and shaurl and os.access(str(b.parent), os.W_OK))
    return {"enabled": True, "version": VERSION, "latest": tag, "newer": _vt(tag) > _vt(VERSION), "url": j.get("html_url", ""), "notes": str(j.get("body", ""))[:3000],
            "canInstall": can, "_asset": asset, "_sha": shaurl}


def _app_bundle():
    """The installed .app this server is running from (None when run from source/browser)."""
    for a in Path(__file__).resolve().parents:
        if a.suffix == ".app" and (a / "Contents" / "Info.plist").exists():
            return a
    return None


def _http_get(url, limit, ua="highhxapp"):
    import urllib.request
    base = os.environ.get("JOT_UPDATE_TEST")
    ok = (REPO and url.startswith("https://github.com/%s/releases/download/" % REPO)) or (not REPO and SITE.startswith("https://") and url.startswith(SITE.rstrip("/") + "/")) or (base and url.startswith(base))
    if not ok:
        raise ValueError("Refusing to download from an unexpected address.")
    rq = urllib.request.Request(url, headers={"User-Agent": ua + "/" + VERSION})
    with urllib.request.urlopen(rq, timeout=60) as r:
        buf = io.BytesIO()
        while True:
            c = r.read(1 << 20)
            if not c:
                break
            buf.write(c)
            if buf.tell() > limit:
                raise ValueError("The update is larger than expected. Stopped.")
        return buf.getvalue()


def _team_id(app):
    try:
        r = subprocess.run(["codesign", "-dv", "--verbose=2", str(app)], capture_output=True, text=True, timeout=30)
        m = re.search(r"TeamIdentifier=(\S+)", r.stderr)
        return "" if not m or m.group(1) == "not" else m.group(1)
    except Exception:
        return ""


UPDATE_STATE = {"phase": "", "err": ""}


def update_install():
    if os.environ.get("HIGHHX_NATIVE_UPDATER") in ("direct","store"):
        raise ValueError("Updates are managed by the native distribution.")
    """Stage a verified native update and keep the prior application bundle."""
    import plistlib
    signed = _signed_release()
    if signed:
        release = signed.fetch()
        app = _app_bundle()
        if not app or not release["target"] or _vt(release["version"]) <= _vt(VERSION) or not _team_id(app):
            raise ValueError("A signed installed application and a newer matching release are required.")
        work = Path(tempfile.mkdtemp(prefix="highhx-secure-update-", dir=app.parent))
        try:
            UPDATE_STATE.update(phase="Downloading…",err="")
            archive = work/"release.zip"
            signed.download(release["target"],archive)
            UPDATE_STATE["phase"]="Verifying…"
            staged=work/"staging"
            staged.mkdir()
            replacement=extract_bundle(archive,staged)
            info=plistlib.loads((replacement/"Contents/Info.plist").read_bytes())
            if info.get("CFBundleIdentifier")!=BUNDLE_ID or info.get("CFBundleShortVersionString")!=release["version"]:
                raise ValueError("The application identity or version differs from the signed release manifest.")
            verified=subprocess.run(["/usr/bin/codesign","--verify","--deep","--strict",str(replacement)],capture_output=True,timeout=30)
            if verified.returncode or _team_id(replacement)!=_team_id(app):
                raise ValueError("The application signature does not match this release publisher.")
            archive.unlink()
            UPDATE_STATE["phase"]="Restarting…"
            swap_app(app,replacement,work,int(os.environ.get("JOT_PARENT_PID") or os.getppid()))
            return {"ok":True,"version":release["version"]}
        except BaseException:
            shutil.rmtree(work)
            raise
    if not os.environ.get("JOT_UPDATE_TEST"):
        raise ValueError("Configure a pinned signed update manifest before installing updates.")
    info = update_check()
    if not info.get("enabled") or not info.get("newer"):
        raise ValueError("You already have the newest version.")
    if not info.get("canInstall"):
        raise ValueError("This copy can't update itself. Use Download instead.")
    app = _app_bundle()
    UPDATE_STATE.update(phase="Downloading…", err="")
    data = _http_get(info["_asset"], 400 * 1024 * 1024)
    want = [info["_sha"][4:]] if info["_sha"].startswith("sha:") else _http_get(info["_sha"], 4096).decode("utf-8", "replace").split()
    if not want or hashlib.sha256(data).hexdigest().lower() != want[0].lower():
        raise ValueError("The download didn't match its checksum, so it was thrown away. Try again.")
    UPDATE_STATE["phase"] = "Checking…"
    work = Path(tempfile.mkdtemp(prefix="hx-update-"))
    z = work / "u.zip"
    z.write_bytes(data)
    out = work / "x"
    out.mkdir()
    if shutil.which("ditto"):
        r = subprocess.run(["ditto", "-x", "-k", str(z), str(out)], capture_output=True, text=True)
    else:
        r = subprocess.run(["unzip", "-q", str(z), "-d", str(out)], capture_output=True, text=True)
    new = next(iter(sorted(out.glob("*.app"))), None)
    if r.returncode or not new:
        raise ValueError("The update file was damaged.")
    try:
        pl = plistlib.loads((new / "Contents" / "Info.plist").read_bytes())
    except Exception:
        raise ValueError("The update file was damaged.")
    if pl.get("CFBundleIdentifier") != BUNDLE_ID:
        raise ValueError("The update is for a different app. Stopped.")
    if _vt(pl.get("CFBundleShortVersionString", "0")) <= _vt(VERSION):
        raise ValueError("The downloaded version is not newer. Stopped.")
    if sys.platform == "darwin" and not os.environ.get("JOT_UPDATE_TEST"):
        v = subprocess.run(["codesign", "--verify", "--deep", "--strict", str(new)], capture_output=True, text=True)
        if v.returncode:
            raise ValueError("The update's signature is not valid. Stopped.")
        mine = _team_id(app)
        if mine and _team_id(new) != mine:
            raise ValueError("The update was signed by someone else. Stopped.")
    stage = app.parent / (app.name + ".new")
    shutil.rmtree(stage, ignore_errors=True)
    if shutil.which("ditto"):
        subprocess.run(["ditto", str(new), str(stage)], check=True)
    else:
        shutil.copytree(new, stage, symlinks=True)
    sc = work / "swap.sh"
    sc.write_text("""#!/bin/bash
PID="$1"; OLD="$2"; NEW="$3"
kill "$PID" 2>/dev/null
for i in $(seq 1 80); do kill -0 "$PID" 2>/dev/null || break; sleep 0.25; done
pkill -f "$OLD/Contents/Resources/server.py" 2>/dev/null
rm -rf "$OLD.prev"
if mv "$OLD" "$OLD.prev" && mv "$NEW" "$OLD"; then
  xattr -dr com.apple.quarantine "$OLD" 2>/dev/null
  [ -n "$JOT_NO_RELAUNCH" ] || open "$OLD"
  sleep 8; rm -rf "$OLD.prev"
else
  [ -d "$OLD.prev" ] && [ ! -d "$OLD" ] && mv "$OLD.prev" "$OLD"
  rm -rf "$NEW"; [ -n "$JOT_NO_RELAUNCH" ] || open "$OLD"
fi
""", encoding="utf-8")
    sc.chmod(0o755)
    UPDATE_STATE["phase"] = "Restarting…"
    env = dict(os.environ)
    subprocess.Popen(["/bin/bash", str(sc), str(os.getppid() if os.environ.get("JOT_PARENT_PID") is None else os.environ["JOT_PARENT_PID"]), str(app), str(stage)], start_new_session=True, env=env,
                     stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, stdin=subprocess.DEVNULL)
    return {"ok": True, "version": pl.get("CFBundleShortVersionString")}


def update_rollback():
    if os.environ.get("HIGHHX_NATIVE_UPDATER") in ("direct","store"):
        raise ValueError("Updates are managed by the native distribution.")
    import plistlib
    app=_app_bundle()
    if not app or not _team_id(app):
        raise ValueError("Use the signed macOS application to roll back.")
    choices=sorted(app.parent.glob(app.name+".previous-*"),key=lambda path:path.stat().st_mtime,reverse=True)
    for previous in choices:
        if not previous.is_dir() or previous.is_symlink() or _team_id(previous)!=_team_id(app):
            continue
        try:
            bundled=plistlib.loads((previous/"Contents/Info.plist").read_bytes())
            if bundled.get("CFBundleIdentifier")!=BUNDLE_ID:continue
            verified=subprocess.run(["/usr/bin/codesign","--verify","--deep","--strict",str(previous)],capture_output=True,timeout=30)
            if verified.returncode:continue
        except (OSError,ValueError):
            continue
        work=Path(tempfile.mkdtemp(prefix="highhx-rollback-"))
        swap_app(app,previous,work,int(os.environ.get("JOT_PARENT_PID") or os.getppid()),mode="rollback")
        return {"ok":True,"version":bundled.get("CFBundleShortVersionString")}
    raise ValueError("No compatible verified application backup is available.")


def release_notes(tag):
    import urllib.request
    base = os.environ.get("JOT_UPDATE_TEST") or "https://api.github.com"
    if not REPO and not os.environ.get("JOT_UPDATE_TEST"):
        return {"notes": ""}
    rq = urllib.request.Request(base + "/repos/%s/releases/tags/v%s" % (REPO or "x/y", re.sub(r"[^\w.-]", "", tag)), headers={"User-Agent": "highhxapp/" + VERSION, "Accept": "application/vnd.github+json"})
    try:
        with urllib.request.urlopen(rq, timeout=6) as r:
            return {"notes": str(json.loads(r.read().decode()).get("body", ""))[:3000]}
    except Exception:
        return {"notes": ""}


def diagnostics_text():
    import platform
    ig = integ_public()
    n = 0
    try:
        n = sum(1 for _ in ROOT.rglob("*.md"))
    except Exception:
        pass
    lines = ["highhxapp %s (build %s)" % (VERSION, BUILD), "macOS %s · %s · Python %s" % (platform.mac_ver()[0] or platform.platform(), platform.machine(), sys.version.split()[0]),
             "Notes: %d .md files" % n, "Mac Calendar: %s · Mac Mail: %s · app-password mail: %s · Google/Microsoft: %s · GitHub token: %s" % (
                 bool(ig.get("mac", {}).get("cal")), bool(ig.get("mac", {}).get("mail")), bool(ig.get("mail", {}).get("user") or ig.get("mail", {}).get("host")), any(isinstance(v, dict) and (v.get("connected") or v.get("email")) for v in (ig.get("oauth") or {}).values()), bool(ig.get("gh", {}).get("has_token"))),
             "Backups: " + str(len(backups_list()["items"])), "Token protection: " + ("on" if TOKEN else "off"), "", "Recent errors:"]
    lines += [_tilde(x) for x in list(DIAG)[-20:]] or ["(none)"]
    return "\n".join(lines)


def pdata_path(pid):
    pid = re.sub(r"[^a-z0-9_-]", "", str(pid).lower())[:40]
    if not pid:
        raise ValueError("bad plugin id")
    return PDATA / (pid + ".json")


GH_OK = re.compile(r"^/(user|issues|search/issues|repos/[\w.-]+/[\w.-]+/(issues|pulls)/\d+)(\?[\w%=&+:@.,/<>-]*)?$")


def gh_get(path):
    import urllib.request, urllib.error
    if not GH_OK.match(path):
        raise ValueError("That GitHub address is not allowed.")
    tok = _gh_token()
    h = {"Accept": "application/vnd.github+json", "User-Agent": "highhxapp", "X-GitHub-Api-Version": "2022-11-28"}
    if tok:
        h["Authorization"] = "Bearer " + tok
    base = os.environ.get("JOT_GH_TEST") or "https://api.github.com"
    try:
        with urllib.request.urlopen(urllib.request.Request(base + path, headers=h), timeout=20) as r:
            return json.loads(r.read().decode("utf-8", "replace"))
    except urllib.error.HTTPError as e:
        raise ValueError({401: "GitHub did not accept that token. Make a new one.", 403: "GitHub is limiting requests. Add a token in Settings → Plugins → GitHub.", 404: "GitHub could not find that. If it is private, add a token.", 422: "GitHub could not read that search."}.get(e.code, "GitHub said no (%d)." % e.code))
    except OSError as e:
        raise ValueError("Could not reach GitHub (" + str(e)[:60] + ")")


def briefing_tasks(limit=60):
    """Open to-dos across all notes, each with an optional due time, newest notes first."""
    now = datetime.now()
    out = []
    files = list(vault_notes())
    files.sort(key=lambda f: f.stat().st_mtime, reverse=True)
    for f in files:
        try:
            lines = f.read_text(encoding="utf-8").split("\n")
        except Exception:
            continue
        title = (lines[0] if lines else "").strip() or f.stem
        for ln in lines:
            m = TODO_OPEN.match(ln)
            if not m or not m.group(1).strip():
                continue
            raw = m.group(1)
            r = REM_RE.search(raw)
            due, text = None, raw.strip()
            if r:
                text = (raw[:r.start()] + raw[r.end():]).strip() or title
                try:
                    due = parse_due(r.group(1), r.group(2), now).isoformat()
                except Exception:
                    pass
            out.append({"text": text, "raw": raw, "path": rel(f), "title": title, "due": due, "icon": ""})
        if len(out) >= 400:
            break
    dated = sorted([t for t in out if t["due"]], key=lambda t: t["due"])
    undated = [t for t in out if not t["due"]]
    return {"tasks": (dated + undated)[:limit], "total": len(out)}


def task_done(path, raw):
    f = safe(path)
    txt = f.read_text(encoding="utf-8")
    old = "- [ ] " + raw
    lines = txt.split("\n")
    for i, ln in enumerate(lines):
        if ln.strip() == old.strip() and TODO_OPEN.match(ln):
            lines[i] = ln.replace("- [ ] ", "- [x] ", 1)
            write_atomic(f, "\n".join(lines))
            return {"ok": True}
    raise ValueError("That to-do changed. Refresh and try again.")


def reminders_load():
    try:
        return json.loads(REMS.read_text(encoding="utf-8"))
    except Exception:
        return {}


def notify(title, body):
    """Send to the phone (ntfy) and/or Mac. Returns what happened."""
    c = cfg_load()
    res = {"phone": None, "mac": None}
    try:
        import urllib.request
        req = urllib.request.Request(c["ntfy_server"].rstrip("/") + "/" + c["ntfy_topic"],
                                     data=body.encode("utf-8"),
                                     headers={"Title": "highhxapp", "Tags": "bell", "Priority": "default"})
        urllib.request.urlopen(req, timeout=10).read()
        res["phone"] = True
    except Exception as e:
        res["phone"] = "failed: " + str(e)[:80]
    if c.get("mac"):
        try:
            DESKTOP.notify(title,body)
            res["mac"] = True
        except (OSError, subprocess.TimeoutExpired, ValueError) as error:
            res["mac"] = "failed: " + str(error)[:80]
    return res


def check_reminders(now=None):
    now = now or datetime.now()
    with _rem_lock:
        reg = reminders_load()
        found = scan_reminders()
        keys = set()
        changed = False
        for key, path, text, token, word, tpart in found:
            keys.add(key)
            if key not in reg:
                try:
                    due = parse_due(word, tpart, now)
                except Exception:
                    continue
                reg[key] = {"due": due.timestamp(), "sent": False, "path": path, "text": text, "seen": now.timestamp()}
                changed = True
            e = reg[key]
            if not e["sent"] and e["due"] <= now.timestamp():
                r = notify("highhxapp reminder", text)
                e["sent"] = True if (r["phone"] is True or r["mac"] is True) else False
                e["result"] = r
                if not e["sent"]:
                    e["due"] = now.timestamp() + 300     # try again in 5 minutes
                changed = True
        for key in list(reg):                            # to-do finished or edited away
            if key not in keys and (not reg[key]["sent"] or now.timestamp() - reg[key]["due"] > 7 * 86400):
                del reg[key]
                changed = True
        if changed:
            write_atomic(REMS, json.dumps(reg))
        return reg


def deliver_local_alerts():
    alerts = ProductivityStore(ROOT).due_alerts()
    if not alerts or sys.platform != "darwin" or not cfg_load().get("mac"):
        return
    script = "on run argv\n display notification (item 2 of argv) with title (item 1 of argv)\nend run"
    for alert in alerts:
        result = subprocess.run(["osascript", "-e", script, alert["title"], alert["body"]],
                                capture_output=True, timeout=10)
        if result.returncode:
            diag_log("Local reminder notification", RuntimeError("macOS declined the notification"))


def reminder_loop():
    while True:
        time.sleep(20)
        try:
            check_reminders()
        except Exception as error:
            diag_log("Note reminders", error)
        try:
            deliver_local_alerts()
        except Exception as error:
            diag_log("Local reminders", error)
        try:
            LocalSync(ROOT).tick()
        except Exception as error:
            diag_log("Local synchronization", error)


SAY_DIR = Path(tempfile.gettempdir()) / "jot-say"


def say_voices():
    """Voices of the Mac's own speech engine (the same ones as System Settings > Spoken Content)."""
    exe = shutil.which("say")
    if not exe:
        return []
    try:
        out = subprocess.run([exe, "-v", "?"], capture_output=True, text=True, timeout=20).stdout
    except Exception:
        return []
    res = []
    for ln in out.splitlines():
        m = re.match(r"^(.+?)\s+([A-Za-z]{2,3}[_-][A-Za-z0-9]+)\s*(?:#.*)?$", ln.strip())
        if m:
            res.append({"name": m.group(1).strip(), "lang": m.group(2).replace("_", "-")})
    return res


def say_file(text, voice, wpm):
    exe = shutil.which("say")
    if not exe:
        raise ValueError("This computer has no speech engine (macOS only).")
    text = " ".join(text.split())[:1200]
    if not text:
        raise ValueError("nothing to say")
    wpm = max(80, min(500, int(wpm)))
    SAY_DIR.mkdir(exist_ok=True)
    for old in SAY_DIR.glob("*.aiff"):          # keep the cache small
        try:
            if time.time() - old.stat().st_mtime > 3600:
                old.unlink()
        except OSError:
            pass
    key = hashlib.sha1(f"{voice}|{wpm}|{text}".encode()).hexdigest()
    f = SAY_DIR / (key + ".aiff")
    if not f.exists():
        tmp = SAY_DIR / (key + ".tmp.aiff")
        cmd = [exe] + (["-v", voice] if voice else []) + ["-r", str(wpm), "-o", str(tmp), "--", text]
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=60)
        if r.returncode != 0 or not tmp.exists():
            raise ValueError((r.stderr or "speech failed").strip()[:200])
        tmp.rename(f)
    return f


def _safe_url(u):
    from urllib.parse import urlparse
    p = urlparse(u)
    if p.scheme not in ("http", "https") or not p.hostname:
        raise ValueError("That is not a web address.")
    if not os.environ.get("JOT_ALLOW_LOCAL"):
        import socket, ipaddress
        try:
            infos = socket.getaddrinfo(p.hostname, None)
        except OSError:
            raise ValueError("Could not find that website.")
        for info in infos:
            ip = ipaddress.ip_address(info[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
                raise ValueError("That address is on your own network, so I won't open it.")
    return u


def fetch_page(url, limit=2_000_000):
    import urllib.request
    _safe_url(url)
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X) AppleWebKit/605 highhxapp", "Accept": "text/html,application/xhtml+xml,*/*;q=0.8", "Accept-Language": "en"})
    try:
        with urllib.request.urlopen(req, timeout=12) as r:
            ctype = r.headers.get("Content-Type", "")
            data = r.read(limit)
            final = r.geturl()
    except Exception as e:
        raise ValueError("Could not open that page (" + str(getattr(e, "reason", e))[:80] + ").")
    m = re.search(rb"charset=[\"']?([\w-]+)", data[:3000], re.I) or re.search(r"charset=([\w-]+)", ctype, re.I)
    enc = (m.group(1).decode() if isinstance(m.group(1), bytes) else m.group(1)) if m else "utf-8"
    try:
        text = data.decode(enc, "replace")
    except LookupError:
        text = data.decode("utf-8", "replace")
    return final, text


def _meta(h, *names):
    import html as _h
    for n in names:
        for pat in (r'<meta[^>]+(?:property|name)=["\']%s["\'][^>]*content=["\']([^"\']*)["\']' % re.escape(n),
                    r'<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']%s["\']' % re.escape(n)):
            m = re.search(pat, h, re.I)
            if m and m.group(1).strip():
                return _h.unescape(m.group(1)).strip()
    return ""


def link_info(url):
    import html as _h
    final, h = fetch_page(url, 400_000)
    t = _meta(h, "og:title", "twitter:title")
    if not t:
        m = re.search(r"(?is)<title[^>]*>(.*?)</title>", h)
        t = _h.unescape(re.sub(r"\s+", " ", m.group(1))).strip() if m else ""
    from urllib.parse import urljoin
    img = _meta(h, "og:image", "twitter:image")
    return {"title": t[:200], "desc": _meta(h, "og:description", "description", "twitter:description")[:300],
            "image": urljoin(final, img) if img else "", "site": _meta(h, "og:site_name")[:80], "url": final}


def html_to_md(h, base=""):
    import html as _h
    from urllib.parse import urljoin
    h = re.sub(r"(?is)<(script|style|noscript|svg|nav|header|footer|aside|form|iframe|template)\b.*?</\1>", " ", h)
    h = re.sub(r"(?is)<!--.*?-->", " ", h)
    for tag in ("article", "main", "body"):
        m = re.search(r"(?is)<%s\b[^>]*>(.*)</%s>" % (tag, tag), h)
        if m and len(re.sub(r"<[^>]+>", "", m.group(1)).strip()) > 400:
            h = m.group(1)
            break
    h = re.sub(r"(?is)<a\b[^>]*href=[\"']([^\"'#][^\"']*)[\"'][^>]*>(.*?)</a>",
               lambda m: "[%s](%s)" % (re.sub(r"<[^>]+>", "", m.group(2)).strip() or "link", urljoin(base, m.group(1))) if re.sub(r"<[^>]+>", "", m.group(2)).strip() else "", h)
    for i in range(1, 7):
        h = re.sub(r"(?is)<h%d\b[^>]*>(.*?)</h%d>" % (i, i), lambda m, i=i: "\n\n" + "#" * min(i, 3) + " " + re.sub(r"<[^>]+>", "", m.group(1)).strip() + "\n", h)
    h = re.sub(r"(?is)<li\b[^>]*>", "\n- ", h)
    h = re.sub(r"(?is)<blockquote\b[^>]*>", "\n> ", h)
    h = re.sub(r"(?i)</(p|div|tr|section|article|ul|ol|table|blockquote)>|<br\s*/?>", "\n", h)
    h = re.sub(r"<[^>]+>", " ", h)
    h = _h.unescape(h)
    lines = [re.sub(r"[ \t ]+", " ", l).strip() for l in h.splitlines()]
    out, blank = [], 0
    for l in lines:
        if not l:
            blank += 1
            if blank == 1 and out:
                out.append("")
            continue
        blank = 0
        out.append(l)
    return "\n".join(out).strip()


def clip_url(url):
    final, h = fetch_page(url)
    import html as _h
    t = _meta(h, "og:title") or ""
    if not t:
        m = re.search(r"(?is)<title[^>]*>(.*?)</title>", h)
        t = _h.unescape(re.sub(r"\s+", " ", m.group(1))).strip() if m else final
    body = html_to_md(h, final)
    if len(body) < 40:
        raise ValueError("That page has no readable text (it may need you to sign in).")
    return {"title": t[:140], "url": final, "text": body[:60000]}


CLIP_HTML = """<!doctype html><html><head><meta charset="utf-8"><title>Clip to highhxapp</title><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
:root{color-scheme:light dark;--bg:#fff;--tx:#1d1d1f;--mu:#86868b;--ln:#e5e5ea;--ac:#ff9f0a}
@media(prefers-color-scheme:dark){:root{--bg:#1c1c1e;--tx:#f5f5f7;--ln:#38383a}}
body{margin:0;background:var(--bg);color:var(--tx);font:14px -apple-system,BlinkMacSystemFont,sans-serif;padding:22px}
h1{font-size:17px;margin:0 0 14px}label{display:block;color:var(--mu);font-size:12px;margin:12px 0 4px}
input,select,textarea{width:100%;box-sizing:border-box;border:1px solid var(--ln);background:transparent;color:inherit;border-radius:8px;padding:8px 10px;font:inherit}
textarea{height:110px;resize:vertical}.row{display:flex;gap:14px;margin-top:10px}.row label{display:flex;gap:6px;align-items:center;margin:0;color:var(--tx);font-size:13px}.row input{width:auto}
button{margin-top:18px;width:100%;background:var(--ac);color:#fff;border:0;border-radius:9px;padding:10px;font:600 14px inherit;cursor:pointer}button:disabled{opacity:.5}
#msg{margin-top:12px;color:var(--mu);min-height:18px}.ok{color:#30b45a!important;font-weight:600}.er{color:#e5484d!important}
</style></head><body><h1>Clip to highhxapp</h1>
<label>Title</label><input id="t"><label>Page</label><input id="u" readonly>
<label>Save into</label><select id="f"></select>
<div class="row"><label><input type="radio" name="m" value="page" checked> Whole page</label><label id="selw" style="display:none"><input type="radio" name="m" value="sel"> Only what I selected</label></div>
<textarea id="s" style="display:none" readonly></textarea>
<button id="go">Save to highhxapp</button><div id="msg"></div>
<script>
const q=new URLSearchParams(location.search),$=s=>document.querySelector(s);
const api=(p,d)=>fetch(p,d===undefined?{}:{method:'POST',headers:{'X-Notes':'1','Content-Type':'application/json'},body:JSON.stringify(d)}).then(async r=>{const j=await r.json();if(!r.ok||j.error)throw new Error(j.error||'Failed');return j});
$('#t').value=q.get('t')||'';$('#u').value=q.get('u')||'';const sel=(q.get('s')||'').trim();
if(sel){$('#selw').style.display='flex';$('#s').value=sel;$('#s').style.display='block';document.querySelector('input[value=sel]').checked=true}
api('/api/tree').then(d=>{$('#f').innerHTML=d.folders.filter(f=>f.name!=='Daily').map(f=>'<option>'+f.name.replace(/</g,'&lt;')+'</option>').join('');$('#f').value='Inbox'});
$('#go').onclick=async()=>{
  const b=$('#go');b.disabled=true;$('#msg').className='';$('#msg').textContent='Saving…';
  try{
    const mode=document.querySelector('input[name=m]:checked').value;let title=$('#t').value.trim()||'Clipped page',body;
    if(mode==='sel'){body=sel}else{const c=await api('/api/clip',{url:$('#u').value});body=c.text;if(!$('#t').value.trim())title=c.title}
    const host=(()=>{try{return new URL($('#u').value).hostname.replace(/^www\\./,'')}catch(e){return 'link'}})();
    const r=await api('/api/new_note',{folder:$('#f').value});
    await api('/api/save',{path:r.path,content:title+'\\n> Source: ['+host+']('+$('#u').value+')\\n\\n'+body});
    $('#msg').className='ok';$('#msg').textContent='Saved to '+$('#f').value+' ✓  You can close this window.';setTimeout(()=>{try{window.close()}catch(e){}},1600);
  }catch(e){$('#msg').className='er';$('#msg').textContent=e.message+(sel?' Try "Only what I selected".':'');b.disabled=false}
};
</script></body></html>"""


# ───────── comments, presence, live changes, sharing on the Wi-Fi ─────────
COMMENTS = ROOT / ".jot-comments.json"
SHARE = ROOT / ".jot-share.json"
_cm_lock = threading.Lock()
PRES = {}
APP_PORT_BOX = {"port": 0}
REMOTE = {"srv": None}


def _jload(p, default):
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except Exception:
        return default


def comments_get(nid):
    with _cm_lock:
        return _jload(COMMENTS, {}).get(nid, [])


def comments_counts():
    with _cm_lock:
        return {k: sum(1 for c in v if not c.get("done")) for k, v in _jload(COMMENTS, {}).items() if v}


def comment_edit(d):
    nid = str(d.get("id", ""))[:40]
    if not nid:
        raise ValueError("no note")
    with _cm_lock:
        all_ = _jload(COMMENTS, {})
        items = all_.setdefault(nid, [])
        if d.get("cid"):
            for c in list(items):
                if c["id"] == d["cid"]:
                    if d.get("del"):
                        items.remove(c)
                    elif "done" in d:
                        c["done"] = bool(d["done"])
        else:
            text = str(d.get("text", "")).strip()[:2000]
            if not text:
                raise ValueError("Write something first")
            items.append({"id": secrets.token_hex(4), "who": str(d.get("who", "Me"))[:40], "text": text, "ts": time.time(), "done": False})
        write_atomic(COMMENTS, json.dumps(all_))
        return {"items": items}


def pulse(cid, who, path, role):
    now = time.time()
    if cid:
        PRES[cid] = {"who": (who or "?")[:30], "path": path, "ts": now, "role": role}
    for k in [k for k, v in PRES.items() if now - v["ts"] > 12]:
        PRES.pop(k, None)
    cnt, mx = 0, 0
    for f in vault_notes():
        if f.parent.name.startswith("."):
            continue
        try:
            st = f.stat()
        except OSError:
            continue
        cnt += 1
        mx = max(mx, st.st_mtime_ns)
    mt = None
    if path:
        try:
            mt = safe(path).stat().st_mtime
        except Exception:
            mt = -1
    here = [{"who": v["who"], "path": v["path"], "role": v["role"]} for k, v in PRES.items() if k != cid]
    return {"stamp": "%d:%d" % (cnt, mx), "mtime": mt, "here": here, "cm": sum(comments_counts().values())}


def lan_ip():
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(("10.255.255.255", 1))
        return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"
    finally:
        s.close()


def share_cfg():
    c = _jload(SHARE, {})
    if not c.get("edit"):
        c.update({"on": False, "edit": secrets.token_urlsafe(6), "view": secrets.token_urlsafe(6)})
    return c


def share_info():
    c = share_cfg()
    port = APP_PORT_BOX["port"] + 1
    ip = lan_ip()
    on = REMOTE["srv"] is not None
    return {"on": on, "ip": ip, "port": port,
            "edit": "http://%s:%d/?key=%s" % (ip, port, c["edit"]), "view": "http://%s:%d/?key=%s" % (ip, port, c["view"]),
            "people": [v["who"] + (" (viewing)" if v["role"] == "view" else "") for v in PRES.values() if v["role"] != "owner" and time.time() - v["ts"] < 12]}


class RH(H):
    """What a teammate on the same Wi-Fi gets: only notes, with a secret link, and only if sharing is on."""
    auth_req = False
    GET_OK = {"/", "/api/ping", "/api/tree", "/api/note", "/api/history", "/api/history_get", "/api/schema", "/api/sheet",
              "/api/pulse", "/api/comments", "/api/comments_count", "/api/linkinfo"}
    POST_EDIT = {"/api/save", "/api/props", "/api/new_note", "/api/delete_note", "/api/move", "/api/pin", "/api/schema", "/api/upload", "/api/comment", "/api/daily", "/api/periodic", "/api/new_folder", "/api/discard"}

    def _cookie(self):
        for part in (self.headers.get("Cookie") or "").split(";"):
            k, _, v = part.strip().partition("=")
            if k == "jotkey":
                return v
        return ""

    def _role(self, key):
        c = share_cfg()
        if key and secrets.compare_digest(key, c["edit"]):
            return "edit"
        if key and secrets.compare_digest(key, c["view"]):
            return "view"
        return None

    def host_ok(self):
        key = parse_qs(urlparse(self.path).query).get("key", [""])[0]
        r = self._role(key) or self._role(self._cookie())
        self.role = r or "none"
        if key and r and self.command == "GET" and urlparse(self.path).path == "/":
            self._set_cookie = key
        return r is not None

    def send(self, code, body, ctype="application/json"):
        if code == 403 and self.role == "none":
            body, ctype = "<h3 style='font-family:sans-serif'>Ask for the highhxapp link again.</h3>", "text/html"
        return super().send(code, body, ctype)

    def end_headers(self):
        k = getattr(self, "_set_cookie", None)
        if k:
            self.send_header("Set-Cookie", "jotkey=%s; Path=/; Max-Age=2592000; SameSite=Lax" % k)
        super().end_headers()

    def allowed(self, method, path):
        if method == "GET":
            return path in self.GET_OK or path.startswith("/asset/")
        if self.role == "edit":
            return path in self.POST_EDIT
        return path == "/api/comment"


def _share_start():
    if REMOTE["srv"] or not APP_PORT_BOX["port"]:
        return
    srv = ThreadingHTTPServer(("0.0.0.0", APP_PORT_BOX["port"] + 1), RH)
    srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    REMOTE["srv"] = srv


def _share_stop():
    srv = REMOTE["srv"]
    REMOTE["srv"] = None
    if srv:
        srv.shutdown()
        srv.server_close()


def share_set(d):
    c = share_cfg()
    if d.get("reset"):
        c.update({"edit": secrets.token_urlsafe(6), "view": secrets.token_urlsafe(6)})
    if "on" in d:
        c["on"] = bool(d["on"])
        try:
            _share_start() if c["on"] else _share_stop()
        except OSError:
            c["on"] = False
            raise ValueError("Could not start sharing (the port is busy).")
    write_atomic(SHARE, json.dumps(c))
    return share_info()


# ───────── calendar (iCal links) and email (IMAP) ─────────
INTEG = ROOT / ".jot-integrations.json"
INTEGRATION_SECRETS = IntegrationSecrets(INTEG)
_ics_cache = {}
LINK_RE = re.compile(r"https?://[^\s<>\"')]*(?:meet\.google\.com|zoom\.us|teams\.microsoft\.com|teams\.live\.com|webex\.com|whereby\.com|gotomeet|bluejeans)[^\s<>\"')]*", re.I)


def integ_load():
    c = _jload(INTEG, {})
    c.setdefault("ics", [])
    c.setdefault("mail", {})
    return INTEGRATION_SECRETS.open(c)


def integ_public():
    c = integ_load()
    m = dict(c["mail"])
    m["has_pass"] = bool(m.pop("pass", ""))
    m.pop("_credential_fields",None)
    oa = {}
    for p in OAUTH_P:
        o = c.get("oauth", {}).get(p, {})
        oa[p] = {"has_client": bool(o.get("client_id")), "connected": bool(o.get("refresh")), "email": o.get("email", ""), "name": OAUTH_P[p]["name"]}
    return {"ics": c["ics"], "mail": m, "oauth": oa, "gh": {"has_token": _gh_configured(c), "legacy": bool(c.get("gh", {}).get("token")), "keychain_available": sys.platform == "darwin"}, "mac": {"ok": sys.platform == "darwin" or bool(os.environ.get("JOT_FAKE_MAC")), "cal": bool(c.get("mac", {}).get("cal")), "mail": bool(c.get("mac", {}).get("mail"))}}


def integ_set(d):
    c = integ_load()
    if "oauth_cfg" in d:
        x = d["oauth_cfg"]
        p = x.get("provider")
        if p not in OAUTH_P:
            raise ValueError("Unknown provider")
        o = c.setdefault("oauth", {}).setdefault(p, {})
        o["client_id"] = str(x.get("client_id", "")).strip()
        if "client_secret" in x:
            o["client_secret"] = str(x.get("client_secret", "")).strip()
        if not o["client_id"]:
            raise ValueError("Paste the Client ID.")
        if p == "google" and not o.get("client_secret"):
            raise ValueError("Paste the Client secret too.")
    if "mac" in d:
        c.setdefault("mac", {}).update({k: bool(v) for k, v in d["mac"].items() if k in ("cal", "mail")})
        _oauth_cache.clear()
    if "oauth_disconnect" in d:
        o = c.setdefault("oauth", {}).get(d["oauth_disconnect"])
        if o:
            for k in ("refresh", "access", "exp", "email"):
                o.pop(k, None)
        _oauth_cache.clear()
    if "ics" in d:
        c["ics"] = [{"name": str(x.get("name", "Calendar"))[:60] or "Calendar", "url": str(x.get("url", "")).strip().replace("webcal://", "https://")} for x in d["ics"] if str(x.get("url", "")).strip()][:8]
        _ics_cache.clear()
    if "mail" in d:
        m = dict(d["mail"])
        old = c["mail"]
        if not m.get("pass"):
            m["pass"] = old.get("pass", "")
        merged = dict(old)
        merged.update({k: (str(v).strip() if k != "pass" else str(v)) for k, v in m.items() if k in ("host", "port", "user", "pass", "mailbox", "watch", "seen")})
        if m.get("watch") != old.get("watch"):
            merged["seen"] = ""
        c["mail"] = merged
        if d.get("mail", {}).get("clear"):
            c["mail"] = {}
    if "gh" in d:
        gh = c.setdefault("gh", {})
        request = d["gh"]
        token = gh.get("token", "") if request.get("migrate") else str(request.get("token", "")).strip()
        if token and (len(token) > 4096 or not token.isascii() or re.search(r"\s", token)):
            raise ValueError("Enter a valid GitHub access token.")
        if token:
            platform_credentials().set(_gh_key(), token)
            gh["keychain"] = True
        elif gh.get("keychain"):
            platform_credentials().delete(_gh_key())
            gh.pop("keychain", None)
        gh.pop("token", None)
    INTEGRATION_SECRETS.save(c)
    try:
        os.chmod(INTEG, 0o600)
    except OSError:
        pass
    return integ_public()


def _ics_unfold(t):
    return re.sub(r"\r?\n[ \t]", "", t.replace("\r\n", "\n").replace("\r", "\n"))


def _ics_unescape(v):
    return v.replace("\\n", "\n").replace("\\N", "\n").replace("\\,", ",").replace("\\;", ";").replace("\\\\", "\\")


def _ics_dt(val, params):
    """-> (datetime aware in local time or date, is_all_day)"""
    from datetime import datetime, date, timezone
    v = val.strip()
    if "VALUE=DATE" in params.upper() and "T" not in v or (len(v) == 8 and v.isdigit()):
        return date(int(v[:4]), int(v[4:6]), int(v[6:8])), True
    fmt = "%Y%m%dT%H%M%S"
    if v.endswith("Z"):
        return datetime.strptime(v[:-1], fmt).replace(tzinfo=timezone.utc).astimezone(), False
    dt = datetime.strptime(v[:15], fmt)
    m = re.search(r"TZID=([^;:]+)", params)
    if m:
        try:
            from zoneinfo import ZoneInfo
            return dt.replace(tzinfo=ZoneInfo(m.group(1).strip('"'))).astimezone(), False
        except Exception:
            pass
    return dt.astimezone() if dt.tzinfo else dt.replace(tzinfo=datetime.now().astimezone().tzinfo), False


def parse_ics(text):
    evs, cur = [], None
    for ln in _ics_unfold(text).split("\n"):
        if ln == "BEGIN:VEVENT":
            cur = {}
        elif ln == "END:VEVENT":
            if cur is not None and "DTSTART" in cur:
                evs.append(cur)
            cur = None
        elif cur is not None and ":" in ln:
            head, _, val = ln.partition(":")
            name, _, params = head.partition(";")
            name = name.upper()
            if name in ("EXDATE",):
                cur.setdefault("EXDATE", []).append((val, params))
            elif name == "ATTENDEE":
                m = re.search(r"CN=([^;:]+)", params)
                cur.setdefault("ATT", []).append((m.group(1).strip('"') if m else val.replace("mailto:", "")))
            else:
                cur[name] = (val, params)
    return evs


def _rrule(s):
    d = {}
    for part in s.split(";"):
        k, _, v = part.partition("=")
        d[k.upper()] = v
    return d


def expand_events(raw, t0, t1):
    """Events overlapping [t0, t1) as dicts, with simple repeat rules expanded."""
    from datetime import datetime, date, timedelta
    out, over = [], set()
    for e in raw:
        if "RECURRENCE-ID" in e:
            try:
                rv, rp = e["RECURRENCE-ID"]
                over.add((e.get("UID", ("", ""))[0], str(_ics_dt(rv, rp)[0])[:16]))
            except Exception:
                pass

    def mk(e, st, en, allday):
        loc = _ics_unescape(e.get("LOCATION", ("", ""))[0])
        desc = _ics_unescape(e.get("DESCRIPTION", ("", ""))[0])
        link = (LINK_RE.search(loc + " " + desc + " " + e.get("URL", ("", ""))[0]) or [None])[0] if (loc or desc or e.get("URL")) else None
        if not link and e.get("X-GOOGLE-CONFERENCE"):
            link = e["X-GOOGLE-CONFERENCE"][0]
        return {"uid": e.get("UID", ("", ""))[0], "title": _ics_unescape(e.get("SUMMARY", ("(no title)", ""))[0]), "start": st.isoformat(), "end": en.isoformat() if en else "",
                "allday": allday, "loc": loc[:200], "desc": desc[:600], "link": link or "", "people": e.get("ATT", [])[:12]}

    for e in raw:
        try:
            st, allday = _ics_dt(*e["DTSTART"])
            if "DTEND" in e:
                en, _ = _ics_dt(*e["DTEND"])
            elif "DURATION" in e:
                m = re.match(r"P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?)?", e["DURATION"][0])
                en = st + timedelta(days=int(m.group(1) or 0), hours=int(m.group(2) or 0), minutes=int(m.group(3) or 0))
            else:
                en = st + (timedelta(days=1) if allday else timedelta())
            span = en - st
            def aware(x):
                return x if not allday else datetime(x.year, x.month, x.day).astimezone()
            ex = set()
            for v, p in e.get("EXDATE", []):
                for one in v.split(","):
                    try:
                        ex.add(str(_ics_dt(one, p)[0])[:16 if not allday else 10])
                    except Exception:
                        pass
            if "RRULE" not in e or "RECURRENCE-ID" in e:
                if aware(en) > t0 and aware(st) < t1:
                    out.append(mk(e, st, en, allday))
                continue
            rr = _rrule(e["RRULE"][0])
            step = int(rr.get("INTERVAL", "1") or 1)
            count = int(rr["COUNT"]) if rr.get("COUNT") else None
            until = None
            if rr.get("UNTIL"):
                try:
                    until = aware(_ics_dt(rr["UNTIL"], "")[0]) if len(rr["UNTIL"]) > 8 else datetime.strptime(rr["UNTIL"][:8], "%Y%m%d").astimezone() + timedelta(days=1)
                except Exception:
                    until = None
            days = {"MO": 0, "TU": 1, "WE": 2, "TH": 3, "FR": 4, "SA": 5, "SU": 6}
            by = [days[x[-2:]] for x in rr.get("BYDAY", "").split(",") if x[-2:] in days]
            freq, n, k = rr.get("FREQ", ""), 0, 0
            base = st
            while k < 5000:
                cands = []
                if freq == "DAILY":
                    cands = [base + timedelta(days=step * k)]
                elif freq == "WEEKLY":
                    wk0 = base - timedelta(days=base.weekday()) + timedelta(weeks=step * k)
                    cands = [wk0 + timedelta(days=d) for d in (by or [base.weekday()])]
                elif freq == "MONTHLY":
                    mth = base.month - 1 + step * k
                    y, mo = base.year + mth // 12, mth % 12 + 1
                    try:
                        cands = [base.replace(year=y, month=mo)]
                    except ValueError:
                        cands = []
                elif freq == "YEARLY":
                    try:
                        cands = [base.replace(year=base.year + step * k)]
                    except ValueError:
                        cands = []
                else:
                    break
                k += 1
                stop = False
                for c in sorted(cands):
                    if c < st:
                        continue
                    if count is not None and n >= count:
                        stop = True
                        break
                    n += 1
                    if until and aware(c) > until:
                        stop = True
                        break
                    if aware(c) >= t1:
                        stop = True
                        break
                    key = str(c)[:16 if not allday else 10]
                    if key in ex or (e.get("UID", ("", ""))[0], key[:16]) in over:
                        continue
                    if aware(c + span) > t0:
                        out.append(mk(e, c, c + span, allday))
                if stop:
                    break
        except Exception:
            continue
    out.sort(key=lambda x: x["start"])
    return out


def cal_events(d0, d1):
    from datetime import datetime, timedelta
    c = integ_load()
    t0 = datetime.strptime(d0, "%Y-%m-%d").astimezone()
    t1 = datetime.strptime(d1, "%Y-%m-%d").astimezone() + timedelta(days=1)
    res = []
    if c.get("mac", {}).get("cal"):
        try:
            res += mac_events(t0, t1)
        except MacClosed:
            pass            # Calendar is closed and this was an automatic refresh: leave it closed
        except Exception as e:
            res.append({"uid": "err-mac", "title": "Could not read Calendar: " + str(e)[:110], "start": t0.date().isoformat(), "end": t0.date().isoformat(), "allday": True, "loc": "", "desc": "", "link": "", "people": [], "cal": "Error"})
    for p in OAUTH_P:
        if oauth_connected(p):
            try:
                res += oauth_events(p, t0, t1)
            except Exception as e:
                res.append({"uid": "err-" + p, "title": "Could not load " + OAUTH_P[p]["name"] + " calendar: " + str(e)[:90], "start": t0.date().isoformat(), "end": t0.date().isoformat(), "allday": True, "loc": "", "desc": "", "link": "", "people": [], "cal": "Error"})
    for cal in c["ics"]:
        url = cal["url"]
        hit = _ics_cache.get(url)
        if not hit or time.time() - hit[0] > 300:
            _safe_url(url)
            final, text = fetch_page(url, 8_000_000)
            hit = (time.time(), parse_ics(text))
            _ics_cache[url] = hit
        for ev in expand_events(hit[1], t0, t1):
            ev["cal"] = cal["name"]
            res.append(ev)
    res.sort(key=lambda x: x["start"])
    return res


def ics_text(title, start, end, desc="", loc=""):
    from datetime import datetime
    def f(s):
        return datetime.fromisoformat(s).astimezone().astimezone(__import__("datetime").timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    esc_ = lambda t: str(t).replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", "\\n")
    return "\r\n".join(["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//highhxapp//EN", "BEGIN:VEVENT", "UID:" + secrets.token_hex(8) + "@jot", "DTSTAMP:" + datetime.utcnow().strftime("%Y%m%dT%H%M%SZ"),
                        "DTSTART:" + f(start), "DTEND:" + f(end), "SUMMARY:" + esc_(title), "DESCRIPTION:" + esc_(desc), "LOCATION:" + esc_(loc),
                        "BEGIN:VALARM", "TRIGGER:-PT10M", "ACTION:DISPLAY", "DESCRIPTION:" + esc_(title), "END:VALARM", "END:VEVENT", "END:VCALENDAR", ""])


# ---- email (read-only IMAP) ----
def _imap():
    import imaplib
    m = integ_load()["mail"]
    if not (m.get("host") and m.get("user") and m.get("pass")):
        raise ValueError("Add your email in Settings first.")
    try:
        im = (imaplib.IMAP4 if os.environ.get("JOT_IMAP_PLAIN") else imaplib.IMAP4_SSL)(m["host"], int(m.get("port") or 993), timeout=20)
        im.login(m["user"], m["pass"])
    except imaplib.IMAP4.error as e:
        raise ValueError("The mail server said no: " + (e.args[0].decode() if e.args and isinstance(e.args[0], bytes) else str(e))[:140] + ". For Gmail use an app password.")
    except OSError as e:
        raise ValueError("Could not reach the mail server (" + str(e)[:60] + ").")
    return im, m


def _hdr(v):
    from email.header import decode_header, make_header
    try:
        return str(make_header(decode_header(v or ""))).strip()
    except Exception:
        return str(v or "")


def _box(im, name, ro=True):
    typ, _ = im.select('"%s"' % (name or "INBOX").replace('"', ""), readonly=ro)
    if typ != "OK":
        raise ValueError('Mailbox "%s" not found.' % name)


_mlcache = {}


def mail_list(q="", n=30, off=0, fresh=False):
    p = oauth_mail_provider()
    if p == "mac":
        k = (q, n, off)
        hit = _mlcache.get(k)
        if hit and time.time() - hit[0] < 45 and not fresh:
            return hit[1]
        try:
            r_ = mac_mail_list(q, n, off)
        except MacClosed:
            return hit[1] if hit else {"items": [], "mailbox": "INBOX", "more": False, "closed": True}     # Mail is closed: don't open it for an automatic refresh
        _mlcache[k] = (time.time(), r_)
        return r_
    if p:
        return oauth_mail_list(p, q, n)
    import email
    from email.utils import parsedate_to_datetime
    im, m = _imap()
    try:
        _box(im, m.get("mailbox"))
        if q.strip():
            args = ["TEXT", q.strip()]
            typ, data = im.uid("SEARCH", "CHARSET", "UTF-8", *[a.encode("utf-8") for a in args]) if not q.isascii() else im.uid("SEARCH", None, "TEXT", '"%s"' % q.replace('"', ""))
        else:
            typ, data = im.uid("SEARCH", None, "ALL")
        uids = (data[0] or b"").split()[-n:][::-1]
        items = []
        for uid in uids:
            typ, d = im.uid("FETCH", uid, "(FLAGS BODY.PEEK[HEADER.FIELDS (FROM SUBJECT DATE)])")
            raw = next((x[1] for x in d if isinstance(x, tuple)), b"")
            flags = next((x[0] for x in d if isinstance(x, tuple)), b"").decode("ascii", "ignore")
            msg = email.message_from_bytes(raw)
            try:
                dt = parsedate_to_datetime(msg.get("Date")).astimezone().isoformat()
            except Exception:
                dt = ""
            frm = _hdr(msg.get("From"))
            items.append({"uid": uid.decode(), "from": frm, "subject": _hdr(msg.get("Subject")) or "(no subject)", "date": dt, "unread": "\\Seen" not in flags})
        return {"items": items, "mailbox": m.get("mailbox") or "INBOX"}
    finally:
        try:
            im.logout()
        except Exception:
            pass


def mail_get(uid):
    if str(uid)[:2] == "a:":
        return mac_mail_get(str(uid)[2:])
    if str(uid)[:2] in ("g:", "m:"):
        return oauth_mail_get(uid)
    import email
    from email import policy
    from email.utils import parsedate_to_datetime
    im, m = _imap()
    try:
        _box(im, m.get("mailbox"))
        typ, d = im.uid("FETCH", str(uid), "(BODY.PEEK[])")
        raw = next((x[1] for x in d if isinstance(x, tuple)), None)
        if not raw:
            raise ValueError("That email is gone.")
        msg = email.message_from_bytes(raw, policy=policy.default)
        body = msg.get_body(preferencelist=("plain", "html"))
        text = ""
        if body is not None:
            c = body.get_content()
            text = c if body.get_content_type() == "text/plain" else html_to_md(c)
        atts = [p.get_filename() for p in msg.iter_attachments() if p.get_filename()]
        try:
            dt = parsedate_to_datetime(msg.get("Date")).astimezone().isoformat()
        except Exception:
            dt = ""
        return {"uid": str(uid), "from": _hdr(msg.get("From")), "to": _hdr(msg.get("To")), "subject": _hdr(msg.get("Subject")) or "(no subject)", "date": dt,
                "text": re.sub(r"\n{3,}", "\n\n", text).strip()[:60000], "attachments": atts, "id": _hdr(msg.get("Message-ID"))}
    finally:
        try:
            im.logout()
        except Exception:
            pass


# ---- the Mac's own Calendar and Mail apps (read-only, via AppleScript) ----
FS, RS = "\x1f", "\x1e"


_MAC_LAUNCHED = {}       # apps highhxapp itself started (app -> last time highhxapp used it)
_MAC_LOCK = threading.Lock()


def _front_app():
    """Name of the app the person is looking at right now ('' if unknown). Needs no permission."""
    try:
        a = subprocess.run(["lsappinfo", "front"], capture_output=True, text=True, timeout=5).stdout.strip()
        r = subprocess.run(["lsappinfo", "info", "-only", "name", a], capture_output=True, text=True, timeout=5).stdout
        m = re.search(r'"LSDisplayName"="([^"]+)"', r) or re.search(r'name"?\s*=\s*"([^"]+)"', r)
        return m.group(1) if m else ""
    except Exception:
        return ""


_BG = threading.local()      # set while an automatic (not clicked-by-the-person) request is running


class MacClosed(Exception):
    pass


def _mac_running(app):
    try:
        return subprocess.run(["pgrep", "-x", app], capture_output=True, timeout=5).returncode == 0
    except Exception:
        return False


def _mac_app_use(app):
    """Before talking to Calendar/Mail: if the app isn't running, start it HIDDEN (no window pops up, no focus stolen).
    Apps the person opened themselves are never touched; apps highhxapp started are quit again once idle."""
    if os.environ.get("JOT_FAKE_MAC") and getattr(_BG, "on", False) and os.environ.get("JOT_FAKE_CLOSED"):
        raise MacClosed(app)
    if sys.platform != "darwin" or os.environ.get("JOT_FAKE_MAC"):
        return
    if getattr(_BG, "on", False) and not _mac_running(app):
        raise MacClosed(app)        # automatic work never starts Calendar or Mail
    with _MAC_LOCK:
        if app in _MAC_LAUNCHED:
            _MAC_LAUNCHED[app] = time.time()
            return
        try:
            if subprocess.run(["pgrep", "-x", app], capture_output=True, timeout=5).returncode == 0:
                return          # it was already open: it is the person's, leave it alone
            subprocess.run(["open", "-g", "-j", "-a", app], capture_output=True, timeout=15)
            _MAC_LAUNCHED[app] = time.time()
        except Exception:
            pass


def _mac_reaper():
    while True:
        time.sleep(6)
        with _MAC_LOCK:
            items = list(_MAC_LAUNCHED.items())
        if not items:
            continue
        front = _front_app()
        for app, ts in items:
            if front == app:    # the person is using it now: it is theirs, never close it
                with _MAC_LOCK:
                    _MAC_LAUNCHED.pop(app, None)
            elif time.time() - ts > 25:
                try:
                    subprocess.run(["osascript", "-e", 'tell application "%s" to quit' % app], capture_output=True, timeout=20)
                except Exception:
                    pass
                with _MAC_LOCK:
                    if _MAC_LAUNCHED.get(app) == ts:
                        _MAC_LAUNCHED.pop(app, None)


def _osa(script, timeout=60, args=()):
    if os.environ.get("JOT_FAKE_MAC"):          # test hook: canned answers instead of the real Mac apps
        fk = Path(os.environ["JOT_FAKE_MAC"])
        for _app in ("Calendar", "Mail"):
            if 'tell application "%s"' % _app in script:
                _mac_app_use(_app)
        if 'tell application "Calendar"' in script:
            return fk.read_text(encoding="utf-8") if fk.exists() else ""
        if "set jA to " in script:
            rows = (fk.parent / "fakemail.txt").read_text(encoding="utf-8").split(RS)
            a = int(re.search(r"set jA to (\d+)", script).group(1))
            b = int(re.search(r"set jB to (\d+)", script).group(1))
            return RS.join(rows[a - 1:b])
        if "mail attachments" in script:
            return FS.join(["Asha <a@x.com>", "Subject number 1", "2026-11-28-36000", "me@x.com", "f.pdf|", "Hello body"])
        return ""
    for _app in ("Calendar", "Mail"):
        if 'tell application "%s"' % _app in script:
            _mac_app_use(_app)
    r = subprocess.run(["osascript", "-e", script, *args], capture_output=True, text=True, timeout=timeout)
    for _app in ("Calendar", "Mail"):
        if 'tell application "%s"' % _app in script:
            _mac_app_use(_app)       # refresh the idle timer after the work
    if r.returncode != 0:
        e = (r.stderr or "").strip()
        if "-1743" in e or "not authorized" in e.lower():
            raise ValueError("highhxapp is not allowed to read this yet. Open System Settings → Privacy & Security → Automation and switch on highhxapp.")
        raise ValueError("The Mac said: " + (" ".join(e.split())[:300] if e else "no answer (it may still be starting, try again)"))
    return r.stdout.rstrip("\n")


def _as_date(var, y, m, d, secs=0):
    return "set %s to (current date)\nset day of %s to 1\nset year of %s to %d\nset month of %s to %d\nset day of %s to %d\nset time of %s to %d\n" % (var, var, var, y, var, m, var, d, var, secs)


def mac_probe():
    from datetime import datetime as _dt, timedelta as _td
    t = _dt.now().astimezone()
    mac_events(t, t + _td(days=1))


def mac_events(t0, t1):
    from datetime import datetime, timedelta
    key = ("mac", t0.isoformat(), t1.isoformat())
    hit = _oauth_cache.get(key)
    if hit and time.time() - hit[0] < 120:
        return hit[1]
    s = _as_date("d0", t0.year, t0.month, t0.day) + _as_date("d1", t1.year, t1.month, t1.day) + """
set jFS to (ASCII character 31)
set jRS to (ASCII character 30)
set jOut to ""
tell application "Calendar"
  repeat with jC in calendars
    try
      set jCn to name of jC
      set jEvs to (every event of jC whose start date is greater than or equal to jD0 and start date is less than jD1)
      repeat with jE in jEvs
        set jSd to start date of jE
        set jEd to end date of jE
        set jLoc to ""
        set jDs to ""
        set jU to ""
        try
          set jLoc to location of jE
          if jLoc is missing value then set jLoc to ""
        end try
        try
          set jDs to description of jE
          if jDs is missing value then set jDs to ""
        end try
        try
          set jU to url of jE
          if jU is missing value then set jU to ""
        end try
        set jOut to jOut & jCn & jFS & (summary of jE) & jFS & (year of jSd) & "-" & ((month of jSd) as integer) & "-" & (day of jSd) & "-" & (time of jSd) & jFS & (year of jEd) & "-" & ((month of jEd) as integer) & "-" & (day of jEd) & "-" & (time of jEd) & jFS & (allday event of jE) & jFS & jLoc & jFS & jDs & jFS & jU & jFS & (uid of jE) & jRS
      end repeat
    end try
  end repeat
end tell
return jOut
"""
    raw = _osa(s, 90)
    res = []

    def dt(x):
        y, mo, d, sec = [int(v) for v in x.split("-")]
        return datetime(y, mo, d) + timedelta(seconds=sec)
    for rec in raw.split(RS):
        f = rec.split(FS)
        if len(f) < 9:
            continue
        cn, title, a, b, allday, loc, ds, url, uid = f[:9]
        try:
            st, en = dt(a), dt(b)
        except Exception:
            continue
        ad = allday.strip().lower() == "true"
        mm = LINK_RE.search(ds + " " + loc + " " + url)
        res.append({"uid": uid, "title": title or "(no title)", "start": st.date().isoformat() if ad else st.astimezone().isoformat(), "end": (en - timedelta(days=1)).date().isoformat() if ad and en > st else (en.date().isoformat() if ad else en.astimezone().isoformat()),
                    "allday": ad, "loc": loc, "desc": ds[:2000], "link": mm.group(0) if mm else "", "people": [], "cal": cn})
    res.sort(key=lambda x: x["start"])
    _oauth_cache[key] = (time.time(), res)
    return res


def _mdate(x):
    from datetime import datetime, timedelta
    try:
        y, mo, d, sec = [int(v) for v in x.split("-")]
        return (datetime(y, mo, d) + timedelta(seconds=sec)).astimezone().isoformat()
    except Exception:
        return ""


_MAC_FIND = """
    set jM to missing value
    if %(idx)d > 0 then
      try
        set jC to message %(idx)d of inbox
        if (id of jC) is %(mid)s then set jM to jC
      end try
    end if
    if jM is missing value then set jM to first message of inbox whose id is %(mid)s
"""


def _mac_uid(u):
    p = str(u).split(":")
    if not p[0].isdigit():
        raise ValueError("Bad email id")
    return p[0], (int(p[1]) if len(p) > 1 and p[1].isdigit() else 0)


def mac_mail_list(q="", n=30, off=0):
    n = max(1, min(int(n), 60))
    off = max(0, int(off))
    qq = q.replace("\\", "").replace('"', "")
    if qq.strip():
        pick = 'set jMs to (messages of inbox whose subject contains "%s" or sender contains "%s")\n  set jTot to count of jMs\n  set jA to %d\n  set jB to %d\n  if jB > jTot then set jB to jTot\n  if jA > jB then return ""\n  set jMs to items jA thru jB of jMs\n  set jOfs to 0' % (qq, qq, off + 1, off + n)
    else:
        pick = 'set jTot to count of messages of inbox\n  set jA to %d\n  set jB to %d\n  if jB > jTot then set jB to jTot\n  if jA > jB then return ""\n  set jMs to messages jA thru jB of inbox\n  set jOfs to %d' % (off + 1, off + n, off)
    loop = """    set jOut to {}
    repeat with jI from 1 to count of jMs
      set jMsg to item jI of jMs
      set jDr to date received of jMsg
      set end of jOut to ((id of jMsg) as text) & ":" & (jOfs + jI) & jFS & (sender of jMsg) & jFS & (subject of jMsg) & jFS & (year of jDr) & "-" & ((month of jDr) as integer) & "-" & (day of jDr) & "-" & (time of jDr) & jFS & ((read status of jMsg) as text)
    end repeat"""
    bulk = """    set jIds to id of (messages jA thru jB of inbox)
    set jSnd to sender of (messages jA thru jB of inbox)
    set jSub to subject of (messages jA thru jB of inbox)
    set jDts to date received of (messages jA thru jB of inbox)
    set jRds to read status of (messages jA thru jB of inbox)
    set jOut to {}
    repeat with jI from 1 to count of jIds
      set jDr to item jI of jDts
      set end of jOut to ((item jI of jIds) as text) & ":" & (jOfs + jI) & jFS & (item jI of jSnd) & jFS & (item jI of jSub) & jFS & (year of jDr) & "-" & ((month of jDr) as integer) & "-" & (day of jDr) & "-" & (time of jDr) & jFS & ((item jI of jRds) as text)
    end repeat"""
    if qq.strip():
        body = loop
    else:
        body = "  try\n" + bulk + "\n  on error\n" + loop + "\n  end try"
    s = """
set jFS to (ASCII character 31)
set jRS to (ASCII character 30)
tell application "Mail"
  %s
%s
  set AppleScript's text item delimiters to jRS
  return jOut as text
end tell
""" % (pick, body)
    raw = _osa(s, 120)
    items = []
    for rec in raw.split(RS):
        f = rec.split(FS)
        if len(f) < 5:
            continue
        items.append({"uid": "a:" + (f[0] if not qq.strip() else f[0].split(":")[0] + ":0"), "from": f[1], "subject": f[2] or "(no subject)", "date": _mdate(f[3]), "unread": f[4].strip().lower() != "true"})
    return {"items": items, "mailbox": "INBOX", "more": len(items) >= n}


def mac_mail_get(uid):
    mid, idx = _mac_uid(uid)
    s = """
set jFS to (ASCII character 31)
tell application "Mail"
  %s
  set jAn to ""
  try
    repeat with jA in mail attachments of jM
      set jAn to jAn & (name of jA) & "|"
    end repeat
  end try
  set jTr to ""
  try
    repeat with jR in to recipients of jM
      set jTr to jTr & (address of jR) & ", "
    end repeat
  end try
  set jDr to date received of jM
  return (sender of jM) & jFS & (subject of jM) & jFS & (year of jDr) & "-" & ((month of jDr) as integer) & "-" & (day of jDr) & "-" & (time of jDr) & jFS & jTr & jFS & jAn & jFS & (content of jM)
end tell
""" % (_MAC_FIND % {"mid": mid, "idx": idx})
    f = _osa(s, 90).split(FS, 5)
    if len(f) < 6:
        raise ValueError("That email is gone.")
    return {"uid": "a:" + str(uid), "from": f[0], "to": f[3].rstrip(", "), "subject": f[1] or "(no subject)", "date": _mdate(f[2]),
            "text": re.sub(r"\n{3,}", "\n\n", f[5].replace("\r", "")).strip()[:60000], "attachments": [x for x in f[4].split("|") if x], "id": mid}


def mac_mail_reply(uid, body, reply_all=False):
    mid, idx = _mac_uid(uid)
    if not body.strip():
        raise ValueError("Write your reply first.")
    s = """on run argv
  set jB to item 1 of argv
  tell application "Mail"
    %s
    set jR to reply jM opening window false reply to all %s
    set content of jR to jB & return & return & (content of jR)
    send jR
  end tell
end run""" % (_MAC_FIND % {"mid": mid, "idx": idx}, "true" if reply_all else "false")
    _osa(s, 60, (body,))
    return {"ok": True}


# ---- sign in with Google / Microsoft (OAuth, read-only) ----
_oauth_cache = {}
_oauth_pending = {}
_T = os.environ.get("JOT_OAUTH_TEST", "").rstrip("/")
OAUTH_P = {
    "google": {"name": "Google", "auth": "https://accounts.google.com/o/oauth2/v2/auth", "token": "https://oauth2.googleapis.com/token",
               "cal": "https://www.googleapis.com/calendar/v3", "mail": "https://gmail.googleapis.com/gmail/v1/users/me",
               "scope": "https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/gmail.readonly", "ruri": "http://127.0.0.1:%d/oauth/cb"},
    "ms": {"name": "Microsoft", "auth": "https://login.microsoftonline.com/common/oauth2/v2.0/authorize", "token": "https://login.microsoftonline.com/common/oauth2/v2.0/token",
           "cal": "https://graph.microsoft.com/v1.0/me", "mail": "https://graph.microsoft.com/v1.0/me",
           "scope": "offline_access User.Read Calendars.Read Mail.Read", "ruri": "http://localhost:%d/oauth/cb"},
}
if _T:
    for _p, _v in OAUTH_P.items():
        for _k in ("token", "cal", "mail"):
            _v[_k] = _T + "/" + _p + "/" + _k


def oauth_connected(p):
    return bool(integ_load().get("oauth", {}).get(p, {}).get("refresh"))


def oauth_mail_provider():
    if integ_load().get("mac", {}).get("mail"):
        return "mac"
    for p in OAUTH_P:
        if oauth_connected(p):
            return p
    return None


def _http_json(url, data=None, headers=None, timeout=20):
    import urllib.request, urllib.error
    from urllib.parse import urlencode
    body = urlencode(data).encode() if isinstance(data, dict) else None
    req = urllib.request.Request(url, data=body, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return json.loads(r.read().decode("utf-8", "replace") or "{}")
    except urllib.error.HTTPError as e:
        try:
            j = json.loads(e.read().decode("utf-8", "replace"))
            msg = (j.get("error_description") or (j.get("error") if isinstance(j.get("error"), str) else (j.get("error") or {}).get("message")) or "")
        except Exception:
            msg = ""
        raise ValueError("%s said no (%d) %s" % (url.split("/")[2], e.code, str(msg)[:140]))
    except OSError as e:
        raise ValueError("Could not reach " + url.split("/")[2] + " (" + str(e)[:50] + ")")


def oauth_start(p):
    import hashlib, base64
    from urllib.parse import urlencode
    c = integ_load().get("oauth", {}).get(p, {})
    if not c.get("client_id"):
        raise ValueError("Set up this sign-in first.")
    ver = secrets.token_urlsafe(48)
    st = secrets.token_urlsafe(16)
    _oauth_pending[st] = (p, ver, time.time())
    ch = base64.urlsafe_b64encode(hashlib.sha256(ver.encode()).digest()).rstrip(b"=").decode()
    port = APP_PORT_BOX.get("port", APP_PORT)
    q = {"client_id": c["client_id"], "redirect_uri": OAUTH_P[p]["ruri"] % port, "response_type": "code", "scope": OAUTH_P[p]["scope"], "state": st,
         "code_challenge": ch, "code_challenge_method": "S256"}
    if p == "google":
        q.update({"access_type": "offline", "prompt": "consent"})
    else:
        q["prompt"] = "select_account"
    base = OAUTH_P[p]["auth"] if not _T else _T + "/" + p + "/auth"
    return {"url": base + "?" + urlencode(q)}


def _save_oauth(p, **kw):
    c = integ_load()
    c.setdefault("oauth", {}).setdefault(p, {}).update(kw)
    INTEGRATION_SECRETS.save(c)
    try:
        os.chmod(INTEG, 0o600)
    except Exception:
        pass


def oauth_callback(q):
    st = q.get("state", [""])[0]
    hit = _oauth_pending.pop(st, None)
    if q.get("error"):
        raise ValueError("Sign-in was cancelled: " + q["error"][0])
    if not hit or time.time() - hit[2] > 900:
        raise ValueError("This sign-in link expired. Press the button in highhxapp again.")
    p, ver, _ = hit
    c = integ_load()["oauth"][p]
    port = APP_PORT_BOX.get("port", APP_PORT)
    data = {"client_id": c["client_id"], "code": q.get("code", [""])[0], "grant_type": "authorization_code", "redirect_uri": OAUTH_P[p]["ruri"] % port, "code_verifier": ver}
    if c.get("client_secret"):
        data["client_secret"] = c["client_secret"]
    if p == "ms":
        data["scope"] = OAUTH_P[p]["scope"]
    t = _http_json(OAUTH_P[p]["token"], data)
    if not t.get("refresh_token"):
        raise ValueError("No long-lived access was granted. Try again and allow everything it asks.")
    _save_oauth(p, refresh=t["refresh_token"], access=t.get("access_token", ""), exp=time.time() + int(t.get("expires_in", 3000)) - 60)
    try:
        if p == "google":
            email_ = _oauth_get(p, OAUTH_P[p]["mail"] + "/profile").get("emailAddress", "")
        else:
            j = _oauth_get(p, OAUTH_P[p]["cal"])
            email_ = j.get("mail") or j.get("userPrincipalName") or ""
        _save_oauth(p, email=email_)
    except Exception:
        pass
    _oauth_cache.clear()
    return p


def _token(p):
    c = integ_load().get("oauth", {}).get(p, {})
    if not c.get("refresh"):
        raise ValueError("Not signed in to " + OAUTH_P[p]["name"] + ".")
    if c.get("access") and c.get("exp", 0) > time.time():
        return c["access"]
    data = {"client_id": c["client_id"], "refresh_token": c["refresh"], "grant_type": "refresh_token"}
    if c.get("client_secret"):
        data["client_secret"] = c["client_secret"]
    if p == "ms":
        data["scope"] = OAUTH_P[p]["scope"]
    try:
        t = _http_json(OAUTH_P[p]["token"], data)
    except ValueError as e:
        raise ValueError("Please sign in to %s again in Settings. (%s)" % (OAUTH_P[p]["name"], e))
    _save_oauth(p, access=t["access_token"], exp=time.time() + int(t.get("expires_in", 3000)) - 60, **({"refresh": t["refresh_token"]} if t.get("refresh_token") else {}))
    return t["access_token"]


def _oauth_get(p, url, params=None, extra=None):
    from urllib.parse import urlencode
    if params:
        url += ("&" if "?" in url else "?") + urlencode(params, doseq=True, quote_via=__import__("urllib.parse", fromlist=["quote"]).quote)
    h = {"Authorization": "Bearer " + _token(p), "Accept": "application/json"}
    h.update(extra or {})
    return _http_json(url, headers=h)


def _iso_utc(s):
    from datetime import datetime, timezone
    s = (s or "")[:19]
    return datetime.strptime(s, "%Y-%m-%dT%H:%M:%S").replace(tzinfo=timezone.utc).astimezone().isoformat()


def oauth_events(p, t0, t1):
    from datetime import timezone
    key = (p, t0.isoformat(), t1.isoformat())
    hit = _oauth_cache.get(key)
    if hit and time.time() - hit[0] < 120:
        return hit[1]
    who = integ_load()["oauth"][p].get("email", "")
    tag = OAUTH_P[p]["name"] + (" · " + who if who else "")
    out = []
    A = OAUTH_P[p]
    if p == "google":
        cals = _oauth_get(p, A["cal"] + "/users/me/calendarList", {"minAccessRole": "reader", "maxResults": 20}).get("items", [])
        cals = [x for x in cals if x.get("selected", True) and not x.get("deleted")][:8] or [{"id": "primary", "summary": "Calendar"}]
        for cal in cals:
            from urllib.parse import quote
            r = _oauth_get(p, A["cal"] + "/calendars/" + quote(cal["id"], safe="") + "/events", {"timeMin": t0.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "timeMax": t1.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "singleEvents": "true", "orderBy": "startTime", "maxResults": 250})
            for e in r.get("items", []):
                if e.get("status") == "cancelled":
                    continue
                s_, en = e.get("start", {}), e.get("end", {})
                allday = "date" in s_
                from datetime import datetime
                st = s_["date"] if allday else datetime.fromisoformat(s_["dateTime"].replace("Z", "+00:00")).astimezone().isoformat()
                ed = en.get("date", st) if allday else datetime.fromisoformat(en.get("dateTime", s_["dateTime"]).replace("Z", "+00:00")).astimezone().isoformat()
                desc = e.get("description", "") or ""
                loc = e.get("location", "") or ""
                link = e.get("hangoutLink", "") or next((x.get("uri", "") for x in (e.get("conferenceData", {}) or {}).get("entryPoints", []) if x.get("entryPointType") == "video"), "")
                if not link:
                    mm = LINK_RE.search(desc + " " + loc)
                    link = mm.group(0) if mm else ""
                out.append({"uid": e.get("id", ""), "title": e.get("summary", "(no title)"), "start": st, "end": ed, "allday": allday, "loc": loc, "desc": desc[:2000], "link": link,
                            "people": [a.get("displayName") or a.get("email", "") for a in e.get("attendees", []) if not a.get("self")][:30], "cal": tag if cal.get("primary") or len(cals) == 1 else cal.get("summary", tag)})
    else:
        r = _oauth_get(p, A["cal"] + "/calendarView", {"startDateTime": t0.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "endDateTime": t1.astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "$top": 250, "$orderby": "start/dateTime",
                                     "$select": "id,subject,start,end,isAllDay,location,bodyPreview,onlineMeeting,onlineMeetingUrl,attendees,isCancelled"}, {"Prefer": 'outlook.timezone="UTC"'})
        for e in r.get("value", []):
            if e.get("isCancelled"):
                continue
            allday = bool(e.get("isAllDay"))
            st = e["start"]["dateTime"][:10] if allday else _iso_utc(e["start"]["dateTime"])
            ed = e["end"]["dateTime"][:10] if allday else _iso_utc(e["end"]["dateTime"])
            desc = e.get("bodyPreview", "") or ""
            loc = (e.get("location") or {}).get("displayName", "") or ""
            link = ((e.get("onlineMeeting") or {}).get("joinUrl")) or e.get("onlineMeetingUrl") or ""
            if not link:
                mm = LINK_RE.search(desc + " " + loc)
                link = mm.group(0) if mm else ""
            out.append({"uid": e.get("id", ""), "title": e.get("subject") or "(no title)", "start": st, "end": ed, "allday": allday, "loc": loc, "desc": desc[:2000], "link": link,
                        "people": [(a.get("emailAddress") or {}).get("name", "") for a in e.get("attendees", [])][:30], "cal": tag})
    _oauth_cache[key] = (time.time(), out)
    return out


def _b64d(s):
    import base64
    return base64.urlsafe_b64decode(s + "=" * (-len(s) % 4)).decode("utf-8", "replace")


def oauth_mail_list(p, q="", n=30):
    from email.utils import parsedate_to_datetime
    A = OAUTH_P[p]
    n = max(1, min(int(n), 50))
    items = []
    if p == "google":
        pr = {"maxResults": n, "labelIds": "INBOX"}
        if q.strip():
            pr["q"] = q.strip()
        ids = [m["id"] for m in _oauth_get(p, A["mail"] + "/messages", pr).get("messages", [])]
        from concurrent.futures import ThreadPoolExecutor
        _token(p)

        def one(i):
            return _oauth_get(p, A["mail"] + "/messages/" + i, {"format": "metadata", "metadataHeaders": ["From", "Subject", "Date"]})
        with ThreadPoolExecutor(6) as ex:
            ms = list(ex.map(one, ids))
        for m in ms:
            hd = {h["name"].lower(): h["value"] for h in m.get("payload", {}).get("headers", [])}
            try:
                dt = parsedate_to_datetime(hd.get("date")).astimezone().isoformat()
            except Exception:
                dt = ""
            items.append({"uid": "g:" + m["id"], "from": _hdr(hd.get("from")), "subject": _hdr(hd.get("subject")) or "(no subject)", "date": dt, "unread": "UNREAD" in m.get("labelIds", [])})
    else:
        pr = {"$top": n, "$select": "id,subject,from,receivedDateTime,isRead"}
        if q.strip():
            pr["$search"] = '"' + q.replace('"', "") + '"'
        else:
            pr["$orderby"] = "receivedDateTime desc"
        for m in _oauth_get(p, A["mail"] + "/mailFolders/inbox/messages", pr).get("value", []):
            ea = (m.get("from") or {}).get("emailAddress", {})
            items.append({"uid": "m:" + m["id"], "from": '%s <%s>' % (ea.get("name", ""), ea.get("address", "")) if ea.get("name") else ea.get("address", ""), "subject": m.get("subject") or "(no subject)", "date": m.get("receivedDateTime", ""), "unread": not m.get("isRead", True)})
    return {"items": items, "mailbox": "INBOX"}


def oauth_mail_get(uid):
    from email.utils import parsedate_to_datetime
    from urllib.parse import quote
    p = "google" if uid.startswith("g:") else "ms"
    mid = uid[2:]
    A = OAUTH_P[p]
    if p == "google":
        m = _oauth_get(p, A["mail"] + "/messages/" + quote(mid, safe=""), {"format": "full"})
        hd = {h["name"].lower(): h["value"] for h in m.get("payload", {}).get("headers", [])}
        plain, html, atts = [], [], []

        def walk(pt):
            mt = pt.get("mimeType", "")
            if pt.get("filename"):
                atts.append(pt["filename"])
            elif mt == "text/plain" and pt.get("body", {}).get("data"):
                plain.append(_b64d(pt["body"]["data"]))
            elif mt == "text/html" and pt.get("body", {}).get("data"):
                html.append(_b64d(pt["body"]["data"]))
            for x in pt.get("parts", []) or []:
                walk(x)
        walk(m.get("payload", {}))
        text = "\n".join(plain) if plain else html_to_md("\n".join(html))
        try:
            dt = parsedate_to_datetime(hd.get("date")).astimezone().isoformat()
        except Exception:
            dt = ""
        return {"uid": uid, "from": _hdr(hd.get("from")), "to": _hdr(hd.get("to")), "subject": _hdr(hd.get("subject")) or "(no subject)", "date": dt,
                "text": re.sub(r"\n{3,}", "\n\n", text).strip()[:60000], "attachments": atts, "id": hd.get("message-id", "")}
    m = _oauth_get(p, A["mail"] + "/messages/" + quote(mid, safe=""), {"$select": "subject,from,toRecipients,receivedDateTime,body,hasAttachments"}, {"Prefer": 'outlook.body-content-type="text"'})
    atts = []
    if m.get("hasAttachments"):
        try:
            atts = [x.get("name", "") for x in _oauth_get(p, A["mail"] + "/messages/" + quote(mid, safe="") + "/attachments", {"$select": "name"}).get("value", [])]
        except Exception:
            pass
    ea = (m.get("from") or {}).get("emailAddress", {})
    body = (m.get("body") or {})
    text = body.get("content", "") if body.get("contentType") == "text" else html_to_md(body.get("content", ""))
    return {"uid": uid, "from": '%s <%s>' % (ea.get("name", ""), ea.get("address", "")) if ea.get("name") else ea.get("address", ""),
            "to": ", ".join((x.get("emailAddress") or {}).get("address", "") for x in m.get("toRecipients", [])), "subject": m.get("subject") or "(no subject)", "date": m.get("receivedDateTime", ""),
            "text": re.sub(r"\n{3,}", "\n\n", text).strip()[:60000], "attachments": atts, "id": mid}


OAUTH_DONE = """<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width"><title>highhxapp</title><body style="font:17px -apple-system,system-ui,sans-serif;text-align:center;padding:90px 24px;color:#222"><div style="font-size:46px">%s</div><h2 style="margin:12px 0 6px">%s</h2><p style="color:#777">%s</p>"""


def mail_watch_once():
    """Bring new emails from the 'auto-import' mailbox into highhxapp as notes (max 15 at a time)."""
    c = integ_load()
    m = c["mail"]
    if not (m.get("watch") and m.get("host") and m.get("pass")):
        return 0
    import imaplib
    seen = set(filter(None, (m.get("seen") or "").split(",")))
    saved = 0
    im, _ = _imap()
    try:
        _box(im, m["watch"])
        typ, data = im.uid("SEARCH", None, "ALL")
        uids = [u.decode() for u in (data[0] or b"").split()][-30:]
        first = not m.get("seen") and not seen
        new = [u for u in uids if u not in seen]
        if first:                       # first run: remember what is already there, import only future mails
            seen.update(uids)
            new = []
        for u in new[:15]:
            im.logout()
            old_box = m.get("mailbox")
            m2 = dict(m); m2["mailbox"] = m["watch"]
            mm = None
            im, _ = _imap()
            _box(im, m["watch"])
            typ, d = im.uid("FETCH", u, "(BODY.PEEK[])")
            raw = next((x[1] for x in d if isinstance(x, tuple)), None)
            if raw:
                import email
                from email import policy
                msg = email.message_from_bytes(raw, policy=policy.default)
                body = msg.get_body(preferencelist=("plain", "html"))
                text = ""
                if body is not None:
                    cc = body.get_content()
                    text = cc if body.get_content_type() == "text/plain" else html_to_md(cc)
                subj = _hdr(msg.get("Subject")) or "(no subject)"
                f = ROOT / "Email"
                f.mkdir(exist_ok=True)
                p = unique(f, clean_name(subj))
                write_atomic(p, "%s\n> From %s · %s\n\n%s" % (subj, _hdr(msg.get("From")), _hdr(msg.get("Date")), text.strip()[:60000]))
                saved += 1
            seen.add(u)
    finally:
        try:
            im.logout()
        except Exception:
            pass
        c = integ_load()
        c["mail"]["seen"] = ",".join(sorted(seen, key=lambda x: int(x) if x.isdigit() else 0)[-400:])
        INTEGRATION_SECRETS.save(c)
    return saved


def mac_autoask():
    """On a Mac, ask for Calendar and Mail access right at launch (once per build) so the person just presses OK."""
    if sys.platform != "darwin" or os.environ.get("JOT_FAKE_MAC"):
        return
    time.sleep(4)
    c = integ_load()
    if c.get("mac_asked") == BUILD:
        return
    on = {}
    for key, app, cmd in (("cal", "Calendar", "count of calendars"), ("mail", "Mail", "count of accounts")):
        scr = 'tell application "%s" to return %s' % (app, cmd)
        _mac_app_use(app)
        for attempt in (1, 2):
            try:
                r = subprocess.run(["osascript", "-e", scr], capture_output=True, text=True, timeout=120)
            except Exception:
                break
            if r.returncode == 0:
                on[key] = True
                break
            if attempt == 1 and ("-1743" in r.stderr or "not allowed" in r.stderr.lower()):
                subprocess.run(["tccutil", "reset", "AppleEvents", BUNDLE_ID], capture_output=True)   # forget an old "no" so the pop-up can show again
                continue
            break
    c = integ_load()
    c["mac_asked"] = BUILD
    c.setdefault("mac", {})
    for k in ("cal", "mail"):
        if on.get(k) and k not in c["mac"]:
            c["mac"][k] = True
    INTEGRATION_SECRETS.save(c)
    _oauth_cache.clear()


def mail_loop():
    time.sleep(30)
    while True:
        try:
            mail_watch_once()
        except Exception:
            pass
        time.sleep(300)


def _refresh_vault_indexes(changed):
    NoteSearch(ROOT).search("")
    if changed:
        LocalSync(ROOT).tick(changed=True)


VAULT_WATCHER = VaultWatcher(ROOT, _refresh_vault_indexes, lambda error: diag_log("vault watcher", error))



def _background_index(context, payload):
    context.progress("Indexing local notes and supported text attachments", 20)
    NoteSearch(ROOT).rebuild(context.checkpoint)
    return {"summary": "Search index rebuilt."}


def _background_backup(context, payload):
    context.progress("Writing a private vault backup", 15)
    data = VaultBackup(ROOT, BACKUP_DIR, _NO_BACKUP).create("manual", context.checkpoint)
    return {"summary": data["name"], "files": data["files"], "skipped": data["skipped"]}


def _background_sync(context, payload):
    context.progress("Synchronizing vault files", 15)
    data = LocalSync(ROOT).background(context.checkpoint)
    latest = data["history"][0] if data["history"] else {}
    return {"summary": "Vault synchronization finished.", "errors": latest.get("errors", []),
            "conflicts": len(data.get("conflicts", []))}


def _disk_action(data, *, trash=False):
    job = BACKGROUND.action({"action": "get", "id": data["id"]})
    if job["kind"] != "disk-inventory" or job["state"] != "completed":
        raise ValueError("Select a completed disk scan.")
    root = scan_root(job["result"]["root"], _ide_ok)
    if trash:
        if data.get("confirm") is not True:
            raise ValueError("Confirm the file first.")
        path, inode = review_item(job["result"], data["path"])
        with CLEANER.guard:
            return CLEANER.move(path, inode)
    relative = Path(data["path"])
    if relative.is_absolute() or ".." in relative.parts:
        raise ValueError("Invalid scan item.")
    raw = root / relative
    path = raw.resolve(strict=True)
    if path != raw or not path.is_relative_to(root) or not path.is_file():
        raise ValueError("This item moved or is outside the scanned directory.")
    if data.get("preview") is True:
        from .disk_inventory import preview_item
        return preview_item(job["result"], path, data["path"])
    DESKTOP.reveal(path)
    return {"ok": True}


def _background_disk(context, payload):
    root = scan_root(payload["root"], _ide_ok)
    exclusions = payload.get("exclude", [])
    if not isinstance(exclusions, list) or any(
        not isinstance(name, str) or not name or "/" in name or "\\" in name for name in exclusions
    ):
        raise ValueError("Use file or folder names for exclusions.")
    eligible = cleanup_root(root)
    report = scan_disk(root, hidden=payload.get("hidden") is True,
                     duplicates=payload.get("duplicates") is True,
                     excludes=frozenset(exclusions), context=context,
                     on_samples=(lambda path, rows: CLEANER.remember(context.key, path, rows)) if eligible else None)
    report["cleanup"] = eligible
    return report


ORGANIZER = Organizer(Path.home().resolve() / "Library/Application Support/highhxapp/Organizer", _ide_ok)
CLEANER = Cleaner(Path.home().resolve() / "Library/Application Support/highhxapp/Cleaner",
                  lambda error: diag_log("cleanup", error))
BACKGROUND = BackgroundJobs(ROOT, {"search-rebuild": _background_index, "backup": _background_backup,
                                   "sync": _background_sync, "disk-inventory": _background_disk}, lambda error: diag_log("background jobs", error))

def serve(port, parent=None):
    sweep_empty()
    try:
        trash_expire()
    except Exception:
        pass
    try:
        srv = ThreadingHTTPServer(("127.0.0.1", port), H)
    except OSError:
        return None
    srv.daemon_threads = True
    COLLABORATION_LISTENER.start()
    BACKGROUND.start()
    CLEANER.start()
    ORGANIZER.start(lambda error:diag_log("organizer",error))
    if not VAULT_WATCHER.thread.is_alive() and not VAULT_WATCHER.ended.is_set():
        VAULT_WATCHER.start()
    APP_PORT_BOX["port"] = srv.server_port
    try:
        if not os.environ.get("HIGHHX_SECONDARY_VAULT") and _jload(SHARE, {}).get("on"):
            _share_start()
    except OSError:
        pass
    threading.Thread(target=reminder_loop, daemon=True).start()
    threading.Thread(target=mail_loop, daemon=True).start()
    threading.Thread(target=usage_loop, daemon=True).start()
    threading.Thread(target=backup_loop, daemon=True).start()
    # Calendar and Mail are never started by themselves any more: only when the person presses Allow/Connect
    if sys.platform == "darwin":
        threading.Thread(target=_mac_reaper, daemon=True).start()
    if parent:
        threading.Thread(target=watch_parent, args=(parent,srv.shutdown), daemon=True).start()
    return srv




# ───────────────────────── building and opening the Mac app ─────────────────────────
def sh(*cmd, **kw):
    return subprocess.run(list(cmd), capture_output=True, text=True, **kw)


APP = Path.home() / "Applications" / "highhxapp.app"
LOG = Path.home() / "Library" / "Logs" / "highhxapp.log"


def ping():
    try:
        import urllib.request
        with urllib.request.urlopen(f"http://127.0.0.1:{APP_PORT}/api/ping", timeout=1.5) as r:
            return json.loads(r.read().decode())
    except Exception:
        return None


def log_tail(n=12):
    try:
        return "\n".join(LOG.read_text(errors="replace").strip().split("\n")[-n:])
    except Exception:
        return "(no log yet)"


def wait_for_app(timeout=25):
    """After opening the app, check that it really started and is running THIS version."""
    end = time.time() + timeout
    while time.time() < end:
        p = ping()
        if p:
            if p.get("build") == BUILD:
                print(f"highhxapp is running (version {BUILD}).")
                return True
            print(f"An older highhxapp (version {p.get('build')}) is still running. Quit it from the menu bar icon and run this again.")
            return False
        time.sleep(0.5)
    print("highhxapp did not start. Last lines of ~/Library/Logs/highhxapp.log:\n" + log_tail())
    return False


def installed_ok():
    res = APP / "Contents" / "Resources"
    return (res / "version.txt").exists() and (res / "version.txt").read_text() == BUILD \
        and (APP / "Contents" / "MacOS" / "highhxapp").exists()


def assemble_app(dest, universal=False, python_txt=None):
    """Compile the native shell and lay out <dest>/Contents. Shared by the first-run install and the release build."""
    dest = Path(dest)
    if dest.suffix.lower() != ".app" or dest.is_symlink():
        raise ValueError("Choose an application bundle output ending in .app.")
    if dest.exists() and not (dest / "Contents" / "MacOS" / "highhxapp").is_file():
        raise ValueError("Refusing to replace an unrelated directory or application.")
    dest.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=dest.parent, prefix=".highhx-build-") as output:
        staged = Path(output) / dest.name
        if not _assemble_bundle(staged, universal, python_txt):
            return False
        previous = Path(output) / "previous"
        if dest.exists():
            dest.rename(previous)
        try:
            staged.rename(dest)
        except OSError:
            if previous.exists():
                previous.rename(dest)
            raise
        for item in Path(output).glob("*.entitlements"):
            item.replace(dest.parent / item.name)
    return True


def _assemble_bundle(dest, universal, python_txt):
    from . import mac_distribution
    distribution, linkage = mac_distribution.settings()
    res = dest / "Contents" / "Resources"
    with tempfile.TemporaryDirectory() as td:
        td = Path(td)
        (td / "main.swift").write_text(asset('native/main.swift'), encoding="utf-8")
        (td / "Distribution.swift").write_text(asset("native/Distribution.swift"),encoding="utf8")
        (td / "system.swift").write_text(asset('native/system.swift'), encoding="utf-8")
        (td / "speech.swift").write_text(asset('native/speech.swift'), encoding="utf-8")
        (td / "speech_stub.swift").write_text(asset('native/speech_stub.swift'), encoding="utf-8")

        def compile_with(speech_file, extra_fw):
            archs = ["arm64", "x86_64"] if universal else [None]
            outs = []
            for ar in archs:
                out = td / ("highhxapp-" + ar if ar else "highhxapp")
                tgt = ["-target", ar + "-apple-macos11.0"] if ar else []
                r = sh("swiftc", "-O", "-swift-version", "5", *tgt, "-o", str(out),
                       str(td / "main.swift"), str(td / "system.swift"), str(td / "Distribution.swift"), str(td / speech_file), *linkage,
                       "-framework", "Cocoa", "-framework", "WebKit", "-framework", "Carbon",
                       "-framework", "ServiceManagement", *extra_fw)
                if r.returncode != 0 or not out.exists():
                    return r
                outs.append(out)
            if universal:
                r = sh("lipo", "-create", "-output", str(td / "highhxapp"), *[str(o) for o in outs])
            return r

        r = compile_with("speech.swift", ["-framework", "AVFoundation", "-framework", "Speech"])
        if r.returncode != 0 or not (td / "highhxapp").exists():
            print("Voice-note code could not be built on this Mac; building without it.\n" + (r.stderr or "")[-600:])
            r = compile_with("speech_stub.swift", [])
        if r.returncode != 0 or not (td / "highhxapp").exists():
            print("Couldn't compile the app:\n" + (r.stderr or "")[-2500:])
            return False
        iconset = td / "AppIcon.iconset"
        iconset.mkdir()
        (td / "icon.png").write_bytes(base64.b64decode(asset('resources/icon.b64')))
        for nm, px in (("16x16", 16), ("16x16@2x", 32), ("32x32", 32), ("32x32@2x", 64), ("128x128", 128), ("128x128@2x", 256),
                       ("256x256", 256), ("256x256@2x", 512), ("512x512", 512), ("512x512@2x", 1024)):
            sh("sips", "-z", str(px), str(px), str(td / "icon.png"), "--out", str(iconset / ("icon_%s.png" % nm)))
        sh("iconutil", "-c", "icns", str(iconset), "-o", str(td / "AppIcon.icns"))
        if not (td / "AppIcon.icns").exists():   # fallback: the simple icon the app can draw itself
            sh(str(td / "highhxapp"), "--make-icon", str(iconset))
            sh("iconutil", "-c", "icns", str(iconset), "-o", str(td / "AppIcon.icns"))

        (dest / "Contents" / "MacOS").mkdir(parents=True)
        res.mkdir(parents=True)
        shutil.copy2(td / "highhxapp", dest / "Contents" / "MacOS" / "highhxapp")
        if (td / "AppIcon.icns").exists():
            shutil.copy2(td / "AppIcon.icns", res / "AppIcon.icns")
        (dest / "Contents" / "Info.plist").write_text(asset('native/Info.plist.template').replace("@BUILD@", BUILD).replace("@VERSION@", VERSION).replace("@BUNDLEID@", os.environ.get("JOT_BUNDLE_ID", BUNDLE_ID)), encoding="utf-8")
        source_package = Path(__file__).resolve().parent
        changelog=source_package.parent/"CHANGELOG.md"
        if changelog.exists():
            shutil.copy2(changelog,res/"CHANGELOG.md")
        shutil.copytree(source_package, res / source_package.name,
                        ignore=shutil.ignore_patterns("__pycache__", "*.pyc"))
        (res / "server.py").write_text(
            "from highhxapp.runtime import main\n\nif __name__ == '__main__':\n    main()\n",
            encoding="utf-8",
        )
        if python_txt:
            (res / "python.txt").write_text(python_txt, encoding="utf-8")
        (res / "version.txt").write_text(BUILD, encoding="utf-8")
        from .native_share_build import sign_native_app
        try:
            mac_distribution.configure(dest,distribution)
            sign_native_app(dest, universal)
        except (OSError, ValueError, subprocess.CalledProcessError) as error:
            print(f"Could not sign the macOS build: {error}")
            return False
    return True


def install_app(force=False):
    """Build ~/Applications/highhxapp.app (first run / after an update) and open it."""
    if os.environ.get("HIGHHX_FILTER_STAGE") == "1" or os.environ.get("HIGHHX_FILTER_PROVISIONING_PROFILE"):
        print("Use --build-app with the Network Extension, then install the signed release in /Applications.")
        return False
    res = APP / "Contents" / "Resources"
    if installed_ok() and not force:
        sh("open", str(APP))
        print("Opening highhxapp…   (~/Applications/highhxapp.app)")
        wait_for_app()
        return True

    if sh("which", "swiftc").returncode != 0 or sh("swiftc", "--version").returncode != 0:
        print("\nTo build the real Mac app, the free Apple Command Line Tools are needed.")
        print("Run:  xcode-select --install   then run this again.\n")
        return False

    print("Building highhxapp.app (about 30-60 seconds)…")
    sh("pkill", "-x", "highhxapp")
    old = Path.home() / "Applications" / "Jot.app"       # the app's old name: replace it, don't leave two copies
    if old.exists():
        sh("pkill", "-x", "Jot")
        shutil.rmtree(old, ignore_errors=True)
    sh("pkill", "-f", "highhxapp.app/Contents/Resources/server.py")
    time.sleep(0.4)
    if not assemble_app(APP, python_txt=sys.executable):
        return False

    from .native_share_build import signing_identity
    if not signing_identity():
        sh("codesign", "--force", "--deep", "--sign", "-", str(APP))
    sh("touch", str(APP))
    sh("open", str(APP))
    print("Built. Opening highhxapp…")
    ok = wait_for_app()
    if ok:
        print("\nQuick idea from ANY app:  Ctrl + Option + J   (change it in highhxapp → Settings)")
        print("Closing the window keeps highhxapp in the menu bar (Cmd+Q quits).")
        print("Tip: menu bar icon → 'Open at Login' so the shortcut always works.")
    return ok


def doctor():
    print(f"highhxapp version {BUILD}")
    print("Notes folder:   ", ROOT)
    print("swiftc found:   ", sh("which", "swiftc").returncode == 0)
    print("App installed:  ", APP.exists(), "| up to date:", installed_ok())
    p = ping()
    print("App running:    ", bool(p), ("(version " + str(p.get("build")) + ")") if p else "")
    print("\nLast lines of ~/Library/Logs/highhxapp.log:\n" + log_tail(20))
    print("\nShortcut not working? Open highhxapp → Settings (⌘,) → pick another shortcut and press it.")
    print("If it still never fires, turn on 'backup method' there and allow highhxapp under")
    print("System Settings → Privacy & Security → Accessibility.")



WORKSPACE_LIFECYCLE = Lifecycle((
    Cleanup("organization schedules", ORGANIZER.close),
    Cleanup("transfer workers", TRANSFERS.close),
    Cleanup("macro processes", MACRO_ACTIONS.close),
    Cleanup("scheduled cleanup", CLEANER.close),
    Cleanup("background jobs", BACKGROUND.close),
    Cleanup("vault profiles", VAULT_PROFILES.close),
    Cleanup("vault watcher", VAULT_WATCHER.close),
    Cleanup("collaboration listener", COLLABORATION_LISTENER.close),
    Cleanup("capture files", MAC_CAPTURE.close),
    Cleanup("development processes", DEVELOPMENT_PROJECT.jobs.close),
    Cleanup("mock server", MOCK_WORKSPACE.close),
    Cleanup("debug adapters", DEBUG_WORKSPACE.close),
    Cleanup("language servers", LANGUAGE_WORKSPACE.shutdown),
    Cleanup("notebook kernels", NOTEBOOK_WORKSPACE.shutdown),
), diag_log)

def run_in_browser():
    """Fallback if the native app can't be built: own window via Chrome app mode."""
    global TOKEN
    TOKEN = secrets.token_urlsafe(24)  # only the window we open below can use this server
    srv = serve(PORT)
    url = f"http://127.0.0.1:{PORT}/?jt={TOKEN}"
    if srv is None:
        print("highhxapp is already running. Switch to its window (or quit it first and run this again).")
        return
    else:
        threading.Thread(target=srv.serve_forever, daemon=True).start()
    chrome = "/Applications/Google Chrome.app"
    if sys.platform == "darwin" and os.path.exists(chrome):
        subprocess.Popen(["open", "-na", "Google Chrome", "--args", f"--app={url}",
                          f"--user-data-dir={Path.home() / '.jot-profile'}", "--window-size=1100,720"])
    else:
        webbrowser.open(url)
    if srv is not None:
        print(f"highhxapp running at {url}  (Ctrl+C to quit)")
        try:
            while True:
                time.sleep(3600)
        except KeyboardInterrupt:
            pass
        finally:
            srv.shutdown()
            srv.server_close()
            WORKSPACE_LIFECYCLE.close()


def main():
    a = sys.argv[1:]
    if "--serve" in a:  # started by the native app
        port = int(a[a.index("--port") + 1]) if "--port" in a else APP_PORT
        parent = int(a[a.index("--parent") + 1]) if "--parent" in a else None
        srv = serve(port, parent)
        if not srv:
            raise SystemExit(f"Could not bind HIGHHXAPP to 127.0.0.1:{port}")
        if not os.environ.get("JOT_TOKEN"):
            print(f"http://127.0.0.1:{srv.server_port}/?jt={TOKEN}", flush=True)
        WORKSPACE_LIFECYCLE.run(srv)
        return
    if "--build-app" in a:  # release build (used by the CI workflow): no opening, no signing
        dest = Path(a[a.index("--build-app") + 1]).expanduser().resolve()
        ok = assemble_app(dest, universal="--universal" in a)
        print("Built " + str(dest) if ok else "Build failed")
        sys.exit(0 if ok else 1)
    if "--version" in a:
        print(VERSION)
        return
    if "--doctor" in a:
        return doctor()
    if "--browser" in a or sys.platform != "darwin":
        return run_in_browser()
    if not install_app(force="--rebuild" in a):
        print("Opening a simpler window for now instead (the global shortcut needs the real app)…")
        run_in_browser()

