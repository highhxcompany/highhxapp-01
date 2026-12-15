# Feature status and evidence

The [frontend integration inventory](docs/FRONTEND_AUDIT.md) maps these requirements to the desktop registry and API source. The [HIGHH interface guide](docs/HIGHH_INTERFACE.md) covers the shell and how to register a tool.

The implementation checklist gives the per-capability state. The original source inventory and architecture audit establish existing source evidence. Runtime evidence and limitations are below.

| Requirements | Implementation and evidence | Limitations |
| --- | --- | --- |
| ARCH-001–004, AUDIT-001–005 | Launcher, packaged assets, storage adapter, original source inventory and recovery checksum. Version checks, Python and JS syntax, Swift bundle assembly and fixture workflows | Native GUI startup and broader legacy regression coverage remain |
| NOTES-001, 002, 004, 015–020 | Source editor and graph modules. Chromium opens both graph entry points, filters the graph and saves a Markdown draft with metadata intact | Legacy tree scope and 80-node cap. External edit conflict UI and native WKWebView remain unverified |
| NOTES-045 | Storage snapshot and history handler. Note version round trip exercised | Revision restoration UI and concurrent edits remain |
| COLLAB-026, SEC-002–005, 010–012, 014 | Runtime owner/share handlers and vault path validation. Tests exercise sessions, origin, body size, private paths and viewer permissions | Broader hardening and legacy plugin isolation remain |
| SEARCH-001–006, 008–011, 015–018, 022–023, DATA-003, 010–011 | NoteSearch class, local search route and note switcher. SQLite tests cover query syntax, ranking, refresh, rebuild and concurrency. Chromium opens a result | FTS5 required. Attachment indexing, watchers, date filters and highlighting remain |
| DATA-013 | Atomic text storage adapter. Test verifies replacement, mode preservation and temporary cleanup | Disk-full and power-loss scenarios remain |
| PERF-021–024 | Standard-library process, note and SQLite benchmarks with actual results in the benchmark report | Live server and native startup timings remain |
| BUILD-003, 005, 009, TEST-001–003, 008–011 | Local bundle, plist validation, launcher output and executed regression suite | Signing, notarization, cross-platform and live socket workflows remain |

External blockers include official signing credentials and notarization, Associated Domains hosting and configuration, test environments outside macOS, restricted loopback sockets, and unavailable optional check tools. The rest of the incomplete work is tracked in the checklist.

The next implementation pass added the unverified NOTES, SEARCH and SQL entries identified by their focused-check evidence in the checklist. Fixture checks exercised nested vault operations, period note reuse, search dates and rendering, and read-only SQLite queries. Chromium exercised note embeds, tabs, presentation and SQLite query results. SQLite currently opens one vault-local file at a time in read-only mode. Large cells are previewed and exports cover the displayed result page.

Canvas, projects, productivity, and finance entries added in this pass remain implemented but unverified. Focused fixtures exercised canvas revision checks, project dependency cycles and recurrence, integer ledger and invoice arithmetic, timer controls, habits, and reminders. A Chromium smoke workflow exercised canvas/project saves, timer controls, and invoice creation. Project JSON carries vault attachment references. Financial reports group currencies separately. Invoice PDFs use browser-rendered pages, and no tax or accounting compliance has been evaluated.

The filesystem sync provider remains implemented but unverified. An isolated two-folder check exercised copy, conflict preservation, resolution, and deletion recovery. It syncs portable vault files. Application databases, WebDAV, iCloud-specific integration, peer transports, and native filesystem watchers remain pending.
