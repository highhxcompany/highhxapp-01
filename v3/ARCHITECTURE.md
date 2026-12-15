# Architecture and source audit

The [frontend integration inventory](docs/FRONTEND_AUDIT.md) maps these requirements to the desktop registry and API source. The [HIGHH interface guide](docs/HIGHH_INTERFACE.md) covers the shell and how to register a tool.

## Original repository

The original checkout had one 2,949,873-byte file and no source control metadata, standalone tests, dependency metadata, migrations, release workflow, or separate native project. The Python process uses `ThreadingHTTPServer`; the macOS Swift/Cocoa/WebKit app starts that Python process and loads it in WKWebView. The inline HTML contained font data, CSS, first-party JavaScript and CodeMirror. Browser launches use the same HTTP interface. CLI dispatch covers default native install, browser fallback, service mode, doctor, version and native bundle assembly.

The authoritative vault stores Markdown, an optional trailing `<!--jot {...}-->` JSON object per note, `_assets`, `.history`, `.trash`, and hidden JSON files for pins, database views, comments, reminders, integration settings and link sharing. Existing spreadsheet viewing reads CSV and XLSX directly. The original vault has no application SQLite schema. The block editor converts Markdown on load and assembles Markdown on save. The IDE uses CodeMirror, installed tools, Git, and a Unix PTY. The plugin studio loads trusted local JavaScript in the main renderer. Sharing uses a separate LAN HTTP handler, presence polling and save conflicts. There is no CRDT or general sync engine. Native services include menu bar and shortcut capture, system dialogs, speech and optional mail/calendar integrations.

Audit hotspots include monolithic HTTP routing, repeated CSV and document conversion code, broadly suppressed exceptions, full tree responses with note text, process globals, unbounded legacy caches, and no enforced execution isolation for legacy plugins. The extraction removes ambiguous private CSV helper names across modules. No Python import cycle was introduced between extracted services. Existing convenience integrations and network paths still need individual audit and verification.

## Current modules

| Source | Responsibility |
| --- | --- |
| `app.py` | Launcher and compatibility forwarding for remaining runtime exports |
| `highhxapp/runtime.py` | HTTP owner/share handlers, application lifecycle and remaining legacy services |
| `highhxapp/storage.py` | Vault paths, metadata, atomic writes, history and trash |
| `highhxapp/search.py` | Transactional Markdown catalog and FTS5 query implementation |
| `highhxapp/spreadsheet_reader.py` | CSV and XLSX viewing adapters |
| `highhxapp/conversion.py`, `file_tools.py`, `text_extraction.py` | Local file conversion, toolbox and reading support |
| `highhxapp/code_runner.py` | Existing explicit code-run integration |
| `highhxapp/resources.py` | Asset assembly and build fingerprint |
| `highhxapp/frontend/` | Shell, theme, note editor and feature scripts, including vendored CodeMirror |
| `highhxapp/native/` | Swift sources and bundle manifest template |

The frontend still assembles one ordered document at runtime to preserve its existing classic-script bindings and offline behavior. The remaining runtime and shared frontend state are structural follow-up work. Optional native or installed tools must still be exercised in their respective environments.
