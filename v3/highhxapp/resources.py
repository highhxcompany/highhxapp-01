"""Read packaged application assets without accessing the network."""

from functools import cache
from hashlib import sha256
from pathlib import Path

PACKAGE = Path(__file__).resolve().parent
FRONTEND_PARTS = (
    "index-head.html", "workspace.css", "highh_theme.css", "highh_shell.css", "commercial_utilities.css", "index-body.html", "markdown.js",
    "sheet_viewer.js", "notes.js", "note_tabs.js", "database_views.js", "integrations.js",
    "plugin_isolation.js", "plugins.js", "calculation_parser.js", "utilities.js", "codemirror.js", "ide.js", "knowledge.js", "note_references.js", "source_editor.js", "note_review.js", "sqlite_explorer.js",
    "canvas_model.js", "canvas_render.js", "canvas_tools.js", "canvas_workspace.js",
    "canvas_export.js", "canvas_dialog.js", "project_views.js", "project_editor.js",
    "project_workspace.js", "productivity_time.js", "productivity_lists.js",
    "productivity_workspace.js", "finance_editor.js", "invoice_workspace.js", "finance_workspace.js", "sync_workspace.js", "crm_editor.js", "crm_workspace.js", "book_workspace.js", "sheet_grid.js", "sheet_charts.js", "workbook_workspace.js", "math_markup.js", "diagram_source.js", "diagram_workspace.js", "git_workspace.js", "record_views_extra.js", "github_workspace.js", "sqlite_mutations.js", "lsp_editor.js", "lsp_workspace.js", "ide_palette.js", "package_extensions.js", "marketplace.js", "collaboration_client.js", "collaboration_workspace.js", "workspace_preferences.js", "vault_workspace.js", "split_notes.js", "live_preview.js", "workspace_platform.js", "lazy_workspaces.js", "workspace_records.js", "workspace_developer.js", "workspace_professional.js", "highh_components.js", "feature_catalog.json", "feature_registry.js", "workspace_support.js", "cleaner_workspace.js", "disk_workspace.js", "system_workspace.js", "calculation_workspace.js", "clipboard_shelf.js", "expansion.js", "studio_aac.js", "audio_studio.js", "image_studio.js", "network_activity.js", "transfers.js", "note_collections.js", "highh_theme.js", "menu_manager.js", "organizer.js", "macro_engine.js", "launcher.js", "input_profiles.js", "application_shell.js", "index-tail.html",
)


LAZY_WORKSPACES = frozenset(('http_workspace.js', 'http_websocket.js', 'notebook_workspace.js', 'capture_editor.js', 'capture_recording.js','capture_studio.js','capture_export.js', 'capture_workspace.js', 'docker_workspace.js', 'ssh_workspace.js', 'network_databases.js', 'debug_workspace.js', 'development_workspace.js'))


@cache
def asset(name: str) -> str:
    return (PACKAGE / name).read_text(encoding="utf-8")


@cache
def workspace_page() -> str:
    def content(part):
        source = asset(f"frontend/{part}")
        if part == "feature_catalog.json":
            return "const HIGHH_FEATURE_DATA = " + source.replace("<", "\\u003c") + ";\n"
        return source
    return "".join(content(part) for part in FRONTEND_PARTS)


@cache
def build_id() -> str:
    """Fingerprint shipped code and assets equally in source and in the macOS bundle."""
    digest = sha256()
    sources = list(PACKAGE.glob("*.py"))
    for folder in ("frontend", "native", "resources"):
        sources.extend((PACKAGE / folder).iterdir())
    for path in sorted(sources):
        if path.is_file():
            digest.update(path.relative_to(PACKAGE).as_posix().encode())
            digest.update(b"\0")
            digest.update(path.read_bytes())
    return digest.hexdigest()[:7]
