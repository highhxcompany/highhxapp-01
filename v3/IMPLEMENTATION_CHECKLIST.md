# Implementation checklist

The [commercial checklist](COMMERCIAL_MODULES_CHECKLIST.md) tracks individual requirements. The [capability matrix](docs/COMMERCIAL_UTILITIES.md) describes operating limits, permissions and verification.

The [frontend integration inventory](docs/FRONTEND_AUDIT.md) maps these requirements to the desktop registry and API source. The [HIGHH interface guide](docs/HIGHH_INTERFACE.md) covers the shell and how to register a tool.

IDs are stable within each capability group. Existing source evidence establishes the audit classification. Runtime verification is tracked separately. Detailed evidence and blockers are linked in FEATURE_STATUS.md and TEST_REPORT.md.

<!-- totals -->
**1699 unique tracked requirements** including 1005 baseline entries.

- [COMMERCIAL_MODULES_CHECKLIST](COMMERCIAL_MODULES_CHECKLIST.md) · 515 rows, 122 mapped overlaps, 393 unique additions
  · 151 EXISTING, 364 IMPLEMENTED
- [DEFERRED_REQUIREMENTS](docs/DEFERRED_REQUIREMENTS.md) · 291 rows, 48 mapped overlaps, 243 unique additions
  · 2 BLOCKED, 219 DEFERRED, 30 EXISTING, 37 IMPLEMENTED, 3 PARTIAL
- [DELIVERY_REQUIREMENTS](docs/DELIVERY_REQUIREMENTS.md) · 60 rows, 2 mapped overlaps, 58 unique additions
  · 4 EXISTING, 29 IMPLEMENTED, 5 MISSING, 22 PARTIAL
<!-- end totals -->

Baseline status counts follow. Existing 132, new 843, improved 20, blocked 10.

| Status | Count |
| --- | ---: |
| VERIFIED | 343 |
| IMPLEMENTED_UNVERIFIED | 652 |
| IN_PROGRESS | 0 |
| PENDING | 0 |
| FAILED | 0 |
| BLOCKED | 10 |
| NOT_APPLICABLE | 0 |

| Requirement | Capability | Status | Origin | Evidence or baseline classification |
| --- | --- | --- | --- | --- |
| ARCH-001 | lightweight entry point | VERIFIED | New | Test report / benchmark report |
| ARCH-002 | frontend source extraction | VERIFIED | New | Test report / benchmark report |
| ARCH-003 | native source extraction | VERIFIED | New | Test report / benchmark report |
| ARCH-004 | storage adapter extraction | VERIFIED | New | Test report / benchmark report |
| ARCH-005 | HTTP controller modularity | IMPLEMENTED_UNVERIFIED | New | owner_api.py, application_lifecycle.py, background_jobs.py, runtime.py; owner route context and injectable services |
| ARCH-006 | dependency inversion | IMPLEMENTED_UNVERIFIED | New | owner_api.py, application_lifecycle.py, background_jobs.py, runtime.py; owner route context and injectable services |
| ARCH-007 | dependency injection | IMPLEMENTED_UNVERIFIED | New | owner_api.py, application_lifecycle.py, background_jobs.py, runtime.py; owner route context and injectable services |
| ARCH-008 | domain entities | IMPLEMENTED_UNVERIFIED | New | note_repository.py and CanvasChange in canvas_model.js |
| ARCH-009 | event bus | IMPLEMENTED_UNVERIFIED | New | JobEvents subscription contract in background_jobs.py |
| ARCH-010 | repository contracts | IMPLEMENTED_UNVERIFIED | New | note_repository.py and CanvasChange in canvas_model.js |
| ARCH-011 | undo commands | IMPLEMENTED_UNVERIFIED | New | note_repository.py and CanvasChange in canvas_model.js |
| ARCH-012 | state modeling | IMPLEMENTED_UNVERIFIED | New | owner_api.py, application_lifecycle.py, background_jobs.py, runtime.py; owner route context and injectable services |
| ARCH-013 | graceful shutdown | IMPLEMENTED_UNVERIFIED | New | owner_api.py, application_lifecycle.py, background_jobs.py, runtime.py; owner route context and injectable services |
| AUDIT-001 | source inventory | VERIFIED | New | Test report / benchmark report |
| AUDIT-002 | recoverable original checkpoint | VERIFIED | New | Test report / benchmark report |
| AUDIT-003 | baseline process benchmark | VERIFIED | New | Test report / benchmark report |
| AUDIT-004 | baseline note benchmark | VERIFIED | New | Test report / benchmark report |
| AUDIT-005 | baseline tree benchmark | VERIFIED | New | Test report / benchmark report |
| AUDIT-006 | live loopback benchmark | BLOCKED | Open | Loopback listen returns EPERM in this environment |
| NOTES-001 | Markdown editor | VERIFIED | Improved | Test report / benchmark report |
| NOTES-002 | live preview | VERIFIED | Improved | Test report / benchmark report |
| NOTES-003 | rich-text editing | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-004 | source-preview split | VERIFIED | New | Test report / benchmark report |
| NOTES-005 | tabs | VERIFIED | New | Chromium fixture follows embedded heading, checks footnote and tabs, and advances Markdown slides |
| NOTES-006 | split editing | IMPLEMENTED_UNVERIFIED | New | split_notes.js and synced_blocks.py; independent editing and optimistic cross-note updates |
| NOTES-007 | nested folders | IMPLEMENTED_UNVERIFIED | New | Notes runtime and feature modules; focused fixture checks only |
| NOTES-008 | multiple workspaces | IMPLEMENTED_UNVERIFIED | New | vault_profiles.py, vault_workspace.js; authenticated per-vault workspaces with separate roots and saved layout choices |
| NOTES-009 | multiple vaults | IMPLEMENTED_UNVERIFIED | New | vault_profiles.py, vault_workspace.js; authenticated per-vault workspaces with separate roots and saved layout choices |
| NOTES-010 | wikilinks | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-011 | backlinks | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-012 | outgoing-links panel | IMPLEMENTED_UNVERIFIED | New | Notes runtime and feature modules; focused fixture checks only |
| NOTES-013 | unlinked mentions | IMPLEMENTED_UNVERIFIED | New | Notes runtime and feature modules; focused fixture checks only |
| NOTES-014 | rename link updates | IMPLEMENTED_UNVERIFIED | New | note_link_updates.py, markdown_metadata.py, storage.py, source_editor.js; unambiguous reference rewriting and optional PyYAML |
| NOTES-015 | global graph | VERIFIED | New | Test report / benchmark report |
| NOTES-016 | local graph | VERIFIED | New | Test report / benchmark report |
| NOTES-017 | graph navigation | VERIFIED | New | Test report / benchmark report |
| NOTES-018 | graph folder filter | VERIFIED | New | Test report / benchmark report |
| NOTES-019 | graph tag filter | VERIFIED | New | Test report / benchmark report |
| NOTES-020 | graph property filter | VERIFIED | New | Test report / benchmark report |
| NOTES-021 | YAML frontmatter | IMPLEMENTED_UNVERIFIED | New | note_link_updates.py, markdown_metadata.py, storage.py, source_editor.js; unambiguous reference rewriting and optional PyYAML |
| NOTES-022 | custom properties | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-023 | nested tags | IMPLEMENTED_UNVERIFIED | New | Notes runtime and feature modules; focused fixture checks only |
| NOTES-024 | daily notes | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-025 | weekly notes | IMPLEMENTED_UNVERIFIED | New | Notes runtime and feature modules; focused fixture checks only |
| NOTES-026 | monthly notes | IMPLEMENTED_UNVERIFIED | New | Notes runtime and feature modules; focused fixture checks only |
| NOTES-027 | templates | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-028 | bookmarks | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-029 | favorites | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-030 | recents | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-031 | note aliases | IMPLEMENTED_UNVERIFIED | New | Notes runtime and feature modules; focused fixture checks only |
| NOTES-032 | heading navigation | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-033 | table of contents | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-034 | callouts | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-035 | footnotes | VERIFIED | New | Chromium fixture follows embedded heading, checks footnote and tabs, and advances Markdown slides |
| NOTES-036 | citations | IMPLEMENTED_UNVERIFIED | New | markdown.js; citation references and collapsible callouts |
| NOTES-037 | collapsibles | IMPLEMENTED_UNVERIFIED | New | markdown.js; citation references and collapsible callouts |
| NOTES-038 | block-level references | IMPLEMENTED_UNVERIFIED | New | Notes runtime and feature modules; focused fixture checks only |
| NOTES-039 | heading references | VERIFIED | New | Chromium fixture follows embedded heading, checks footnote and tabs, and advances Markdown slides |
| NOTES-040 | transclusion | VERIFIED | New | Chromium fixture follows embedded heading, checks footnote and tabs, and advances Markdown slides |
| NOTES-041 | embedded note sections | VERIFIED | New | Chromium fixture follows embedded heading, checks footnote and tabs, and advances Markdown slides |
| NOTES-042 | embedded files | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-043 | synced blocks | IMPLEMENTED_UNVERIFIED | New | split_notes.js and synced_blocks.py; independent editing and optimistic cross-note updates |
| NOTES-044 | dynamic collections | IMPLEMENTED_UNVERIFIED | Improved | record_views_extra.js, note_references.js |
| NOTES-045 | version history | VERIFIED | Existing | Test report / benchmark report |
| NOTES-046 | comparisons | IMPLEMENTED_UNVERIFIED | New | Notes runtime and feature modules; focused fixture checks only |
| NOTES-047 | visual diffs | IMPLEMENTED_UNVERIFIED | New | Notes runtime and feature modules; focused fixture checks only |
| NOTES-048 | side-by-side diffs | IMPLEMENTED_UNVERIFIED | New | Notes runtime and feature modules; focused fixture checks only |
| NOTES-049 | revision restoration | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-050 | distraction-free mode | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-051 | focus mode | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-052 | presentation | VERIFIED | New | Chromium fixture follows embedded heading, checks footnote and tabs, and advances Markdown slides |
| NOTES-053 | Markdown slides | VERIFIED | New | Chromium fixture follows embedded heading, checks footnote and tabs, and advances Markdown slides |
| NOTES-054 | document export | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| NOTES-055 | Obsidian import | IMPLEMENTED_UNVERIFIED | New | portable_vault.py and vault_workspace.js; bounded Markdown and attachment archives |
| NOTES-056 | Obsidian export | IMPLEMENTED_UNVERIFIED | New | portable_vault.py and vault_workspace.js; bounded Markdown and attachment archives |
| CANVAS-001 | infinite workspace | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-002 | pan | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-003 | zoom | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-004 | minimap | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-005 | grid | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-006 | snapping | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-007 | text cards | VERIFIED | New | Chromium creates and persists a text card |
| CANVAS-008 | note cards | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-009 | image cards | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-010 | PDF cards | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-011 | file cards | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-012 | document previews | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-013 | shapes | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-014 | connectors | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-015 | arrows | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-016 | flowcharts | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-017 | mind maps | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-018 | freehand | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-019 | handwriting | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-020 | pen | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-021 | eraser | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-022 | pressure | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-023 | grouping | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-024 | locking | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-025 | layers | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-026 | alignment | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-027 | distribution | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-028 | multiple selection | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-029 | drag and drop | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-030 | resize | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-031 | rotate | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-032 | clipboard | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-033 | undo | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-034 | redo | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-035 | shortcuts | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-036 | search | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-037 | SVG export | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-038 | PNG export | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-039 | PDF export | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-040 | JSON Canvas import | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-041 | JSON Canvas export | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-042 | persistence | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| CANVAS-043 | viewport culling | IMPLEMENTED_UNVERIFIED | New | JSON Canvas store and canvas modules; focused checks only |
| DIAGRAM-001 | Mermaid | IMPLEMENTED_UNVERIFIED | New | diagram_source.js, diagram_workspace.js, math_markup.js, diagram_service.py; supported source subset; optional local PlantUML |
| DIAGRAM-002 | PlantUML | IMPLEMENTED_UNVERIFIED | New | diagram_source.js, diagram_workspace.js, math_markup.js, diagram_service.py; supported source subset; optional local PlantUML |
| DIAGRAM-003 | flowcharts | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-004 | sequence | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-005 | class | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-006 | state | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-007 | ER | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-008 | architecture | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-009 | Gantt | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-010 | mind maps | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-011 | inline LaTeX | IMPLEMENTED_UNVERIFIED | New | diagram_source.js, diagram_workspace.js, math_markup.js, diagram_service.py; supported source subset; optional local PlantUML |
| DIAGRAM-012 | block LaTeX | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-013 | preview | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-014 | source editor | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-015 | validation | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-016 | error reporting | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-017 | SVG export | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-018 | PNG export | VERIFIED | New | Chromium family-by-family SVG, LaTeX, diagnostic and actual SVG/PNG download assertions |
| DIAGRAM-019 | note embedding | IMPLEMENTED_UNVERIFIED | New | diagram_source.js, diagram_workspace.js, math_markup.js, diagram_service.py; supported source subset; optional local PlantUML |
| DIAGRAM-020 | local sandbox | IMPLEMENTED_UNVERIFIED | New | diagram_source.js, diagram_workspace.js, math_markup.js, diagram_service.py; supported source subset; optional local PlantUML |
| SHEET-001 | grid | VERIFIED | Existing | Chromium workbook editing and executed formula, CSV and XLSX round-trip tests |
| SHEET-002 | worksheet browsing | VERIFIED | Existing | Chromium workbook editing and executed formula, CSV and XLSX round-trip tests |
| SHEET-003 | worksheet authoring | IMPLEMENTED_UNVERIFIED | New | workbook_store.py, sheet_formula.py, workbook_workspace.js, sheet_grid.js, sheet_charts.js |
| SHEET-004 | editable cells | VERIFIED | New | Chromium workbook editing and executed formula, CSV and XLSX round-trip tests |
| SHEET-005 | formatting | IMPLEMENTED_UNVERIFIED | Improved | workbook_store.py, sheet_formula.py, workbook_workspace.js, sheet_grid.js, sheet_charts.js |
| SHEET-006 | cell references | VERIFIED | New | Chromium workbook editing and executed formula, CSV and XLSX round-trip tests |
| SHEET-007 | relative references | IMPLEMENTED_UNVERIFIED | New | workbook_store.py, sheet_formula.py, workbook_workspace.js, sheet_grid.js, sheet_charts.js |
| SHEET-008 | absolute references | VERIFIED | New | Chromium workbook editing and executed formula, CSV and XLSX round-trip tests |
| SHEET-009 | cross-sheet references | VERIFIED | New | Chromium workbook editing and executed formula, CSV and XLSX round-trip tests |
| SHEET-010 | formula autocomplete | IMPLEMENTED_UNVERIFIED | New | workbook_store.py, sheet_formula.py, workbook_workspace.js, sheet_grid.js, sheet_charts.js |
| SHEET-011 | formula validation | IMPLEMENTED_UNVERIFIED | New | workbook_store.py, sheet_formula.py, workbook_workspace.js, sheet_grid.js, sheet_charts.js |
| SHEET-012 | dependency tracking | IMPLEMENTED_UNVERIFIED | New | workbook_store.py, sheet_formula.py, workbook_workspace.js, sheet_grid.js, sheet_charts.js |
| SHEET-013 | recalculation | VERIFIED | New | Chromium workbook editing and executed formula, CSV and XLSX round-trip tests |
| SHEET-014 | cycle detection | VERIFIED | New | Chromium workbook editing and executed formula, CSV and XLSX round-trip tests |
| SHEET-015 | sorting | IMPLEMENTED_UNVERIFIED | Improved | workbook_store.py, sheet_formula.py, workbook_workspace.js, sheet_grid.js, sheet_charts.js |
| SHEET-016 | filtering | IMPLEMENTED_UNVERIFIED | Improved | workbook_store.py, sheet_formula.py, workbook_workspace.js, sheet_grid.js, sheet_charts.js |
| SHEET-017 | conditional formatting | IMPLEMENTED_UNVERIFIED | New | workbook_store.py, sheet_formula.py, workbook_workspace.js, sheet_grid.js, sheet_charts.js |
| SHEET-018 | data validation | IMPLEMENTED_UNVERIFIED | New | workbook_store.py, sheet_formula.py, workbook_workspace.js, sheet_grid.js, sheet_charts.js |
| SHEET-019 | freeze rows | IMPLEMENTED_UNVERIFIED | New | workbook_store.py, sheet_formula.py, workbook_workspace.js, sheet_grid.js, sheet_charts.js |
| SHEET-020 | freeze columns | IMPLEMENTED_UNVERIFIED | New | workbook_store.py, sheet_formula.py, workbook_workspace.js, sheet_grid.js, sheet_charts.js |
| SHEET-021 | merge cells | IMPLEMENTED_UNVERIFIED | New | workbook_store.py, sheet_formula.py, workbook_workspace.js, sheet_grid.js, sheet_charts.js |
| SHEET-022 | CSV import | VERIFIED | Existing | Chromium workbook editing and executed formula, CSV and XLSX round-trip tests |
| SHEET-023 | CSV export | VERIFIED | Existing | Chromium workbook editing and executed formula, CSV and XLSX round-trip tests |
| SHEET-024 | XLSX import | VERIFIED | Existing | Chromium workbook editing and executed formula, CSV and XLSX round-trip tests |
| SHEET-025 | XLSX export | VERIFIED | Existing | Chromium workbook editing and executed formula, CSV and XLSX round-trip tests |
| SHEET-026 | pivots | VERIFIED | New | Chromium creates all five chart types, verifies canvas pixels and keyboard interaction, generates a pivot, and opens the embedded chart |
| SHEET-027 | interactive charts | VERIFIED | New | Chromium creates all five chart types, verifies canvas pixels and keyboard interaction, generates a pivot, and opens the embedded chart |
| SHEET-028 | bar charts | VERIFIED | New | Chromium creates all five chart types, verifies canvas pixels and keyboard interaction, generates a pivot, and opens the embedded chart |
| SHEET-029 | line charts | VERIFIED | New | Chromium creates all five chart types, verifies canvas pixels and keyboard interaction, generates a pivot, and opens the embedded chart |
| SHEET-030 | pie charts | VERIFIED | New | Chromium creates all five chart types, verifies canvas pixels and keyboard interaction, generates a pivot, and opens the embedded chart |
| SHEET-031 | scatter plots | VERIFIED | New | Chromium creates all five chart types, verifies canvas pixels and keyboard interaction, generates a pivot, and opens the embedded chart |
| SHEET-032 | area charts | VERIFIED | New | Chromium creates all five chart types, verifies canvas pixels and keyboard interaction, generates a pivot, and opens the embedded chart |
| SHEET-033 | note charts | VERIFIED | New | Chromium creates all five chart types, verifies canvas pixels and keyboard interaction, generates a pivot, and opens the embedded chart |
| FORMULA-001 | SUM | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-002 | AVERAGE | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-003 | COUNT | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-004 | COUNTIF | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-005 | SUMIF | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-006 | IF | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-007 | AND | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-008 | OR | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-009 | MIN | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-010 | MAX | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-011 | ROUND | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-012 | INDEX | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-013 | MATCH | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-014 | VLOOKUP | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-015 | XLOOKUP | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-016 | FILTER | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-017 | SORT | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-018 | date functions | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| FORMULA-019 | safe spreadsheet parser | VERIFIED | New | Per-formula value assertions and error cases in test_spreadsheet_formulas.py |
| RECORD-001 | templates | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| RECORD-002 | nested databases | IMPLEMENTED_UNVERIFIED | Improved | record_views_extra.js, database_views.js, note_references.js |
| RECORD-003 | relations | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| RECORD-004 | rollups | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| RECORD-005 | formula properties | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| RECORD-006 | table | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| RECORD-007 | Kanban | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| RECORD-008 | calendar | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| RECORD-009 | timeline | IMPLEMENTED_UNVERIFIED | New | record_views_extra.js, database_views.js, note_references.js |
| RECORD-010 | gallery | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| RECORD-011 | grouping | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| RECORD-012 | saved filters | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| RECORD-013 | embedded views | IMPLEMENTED_UNVERIFIED | Improved | record_views_extra.js, database_views.js, note_references.js |
| IDE-001 | highlighting | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-002 | language modes | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-003 | autocomplete | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-004 | multi-cursor | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-005 | multiple selections | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-006 | folding | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-007 | bracket matching | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-008 | indentation | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-009 | find and replace | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-010 | regex search | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-011 | workspace search | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-012 | snippets | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-013 | formatting | IMPLEMENTED_UNVERIFIED | New | lsp_workspace.js, ide_palette.js, ide.js |
| IDE-014 | linting | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-015 | diagnostics | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-016 | error indicators | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-017 | minimap | IMPLEMENTED_UNVERIFIED | New | lsp_workspace.js, ide_palette.js, ide.js |
| IDE-018 | split editors | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-019 | tabs | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-020 | explorer | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-021 | symbol outline | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-022 | command palette | VERIFIED | New | Chromium launch opens the IDE command palette from its toolbar |
| IDE-023 | configurable shortcuts | IMPLEMENTED_UNVERIFIED | New | lsp_workspace.js, ide_palette.js, ide.js |
| IDE-024 | terminal | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-025 | terminal sessions | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-026 | environment variables | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-027 | virtual environments | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-028 | interpreter selection | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-029 | project settings | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-030 | dependencies | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-031 | package managers | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-032 | build tasks | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-033 | run commands | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| IDE-034 | test explorer | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-035 | test discovery | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-036 | individual tests | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-037 | suite execution | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-038 | test navigation | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-039 | coverage | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-040 | CPU profiling | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-041 | memory profiling | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-042 | dependency graph | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-043 | dev server | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-044 | hot reload | IMPLEMENTED_UNVERIFIED | New | live_preview.js, ide.js; in-place embedded CSS reload and development-server live preview |
| IDE-045 | port management | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| IDE-046 | process management | IMPLEMENTED_UNVERIFIED | New | development_project.py, development_jobs.py, python_development.py, development_workspace.js; Python test and profiler support; npm and pip package management |
| LSP-001 | initialize | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-002 | capabilities | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-003 | document sync | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-004 | completion | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-005 | hover | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-006 | signature help | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-007 | definition | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-008 | declaration | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-009 | implementation | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-010 | references | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-011 | document symbols | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-012 | workspace symbols | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-013 | rename | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-014 | actions | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-015 | diagnostics | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-016 | formatting | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-017 | semantic tokens | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-018 | lifecycle | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-019 | restart | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-020 | Python | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-021 | JavaScript | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-022 | TypeScript | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-023 | HTML | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-024 | CSS | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-025 | JSON | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-026 | YAML | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-027 | C | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-028 | C++ | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-029 | Rust | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-030 | Go | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-031 | Java | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-032 | SQL | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-033 | Bash | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-034 | Markdown | IMPLEMENTED_UNVERIFIED | New | lsp_session.py, lsp_workspace.py, lsp_language.py, lsp_editor.js, lsp_workspace.js; available methods depend on installed server capabilities |
| LSP-035 | detection | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| LSP-036 | installation instructions | VERIFIED | New | Actual clangd discovery, negotiation, C document synchronization, hover, definition, references, outline, rename, formatting, semantic tokens, restart and shutdown |
| DAP-001 | breakpoints | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-002 | conditional breakpoints | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-003 | logpoints | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-004 | start | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-005 | stop | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-006 | pause | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-007 | continue | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-008 | step into | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-009 | step over | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-010 | step out | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-011 | variables | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-012 | watches | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-013 | stack | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-014 | console | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-015 | threads | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-016 | launch profiles | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| DAP-017 | attach | IMPLEMENTED_UNVERIFIED | New | debug_adapter.py, debug_workspace.py, debug_workspace.js; adapter feature support varies and launch or attach may require OS permissions |
| GIT-001 | init | VERIFIED | Existing | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-002 | clone | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| GIT-003 | discovery | VERIFIED | Existing | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-004 | status | VERIFIED | Existing | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-005 | stage | VERIFIED | Existing | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-006 | unstage | VERIFIED | Existing | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-007 | partial staging | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| GIT-008 | commits | VERIFIED | Existing | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-009 | history | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| GIT-010 | commit graph | VERIFIED | New | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-011 | create branch | VERIFIED | Existing | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-012 | switch branch | VERIFIED | Existing | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-013 | compare branches | VERIFIED | New | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-014 | merge | VERIFIED | Existing | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-015 | rebase | IMPLEMENTED_UNVERIFIED | New | git_workspace.py, git_workspace.js, ide.js, runtime.py |
| GIT-016 | cherry-pick | IMPLEMENTED_UNVERIFIED | New | git_workspace.py, git_workspace.js, ide.js, runtime.py |
| GIT-017 | stash | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| GIT-018 | blame | VERIFIED | New | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-019 | file history | VERIFIED | New | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-020 | commit visualization | IMPLEMENTED_UNVERIFIED | New | git_workspace.py, git_workspace.js, ide.js, runtime.py |
| GIT-021 | side-by-side diff | VERIFIED | New | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-022 | conflict editor | IMPLEMENTED_UNVERIFIED | New | git_workspace.py, git_workspace.js, ide.js, runtime.py |
| GIT-023 | remotes | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| GIT-024 | fetch | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| GIT-025 | pull | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| GIT-026 | push | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| GIT-027 | tags | VERIFIED | New | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-028 | GitHub authentication | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| GIT-029 | pull requests | IMPLEMENTED_UNVERIFIED | New | github_workspace.py, github_workspace.js, runtime.py; authenticated GitHub repository required |
| GIT-030 | create pull request | IMPLEMENTED_UNVERIFIED | New | github_workspace.py, github_workspace.js, runtime.py; authenticated GitHub repository required |
| GIT-031 | reviews | IMPLEMENTED_UNVERIFIED | New | github_workspace.py, github_workspace.js, runtime.py; authenticated GitHub repository required |
| GIT-032 | PR comments | IMPLEMENTED_UNVERIFIED | New | github_workspace.py, github_workspace.js, runtime.py; authenticated GitHub repository required |
| GIT-033 | issues | IMPLEMENTED_UNVERIFIED | New | github_workspace.py, github_workspace.js, runtime.py; authenticated GitHub repository required |
| GIT-034 | destructive confirmation | VERIFIED | Improved | Real Git owner endpoint tests verify repository state, file scope and confirmed merge |
| GIT-035 | secure credentials | IMPLEMENTED_UNVERIFIED | New | credentials.py, runtime.py, plugins.js; macOS Keychain or session environment |
| DOCKER-001 | discovery | IMPLEMENTED_UNVERIFIED | New | docker_workspace.py, docker_workspace.js, runtime.py; local daemon access required |
| DOCKER-002 | create | IMPLEMENTED_UNVERIFIED | New | docker_workspace.py, docker_workspace.js, runtime.py; local daemon access required |
| DOCKER-003 | start | IMPLEMENTED_UNVERIFIED | New | docker_workspace.py, docker_workspace.js, runtime.py; local daemon access required |
| DOCKER-004 | stop | IMPLEMENTED_UNVERIFIED | New | docker_workspace.py, docker_workspace.js, runtime.py; local daemon access required |
| DOCKER-005 | restart | IMPLEMENTED_UNVERIFIED | New | docker_workspace.py, docker_workspace.js, runtime.py; local daemon access required |
| DOCKER-006 | logs | IMPLEMENTED_UNVERIFIED | New | docker_workspace.py, docker_workspace.js, runtime.py; local daemon access required |
| DOCKER-007 | terminal | IMPLEMENTED_UNVERIFIED | New | docker_workspace.py, docker_workspace.js, runtime.py; local daemon access required |
| DOCKER-008 | images | IMPLEMENTED_UNVERIFIED | New | docker_workspace.py, docker_workspace.js, runtime.py; local daemon access required |
| DOCKER-009 | volumes | IMPLEMENTED_UNVERIFIED | New | docker_workspace.py, docker_workspace.js, runtime.py; local daemon access required |
| DOCKER-010 | networks | IMPLEMENTED_UNVERIFIED | New | docker_workspace.py, docker_workspace.js, runtime.py; local daemon access required |
| DOCKER-011 | Compose | IMPLEMENTED_UNVERIFIED | New | docker_workspace.py, docker_workspace.js, runtime.py; local daemon access required |
| DOCKER-012 | monitoring | IMPLEMENTED_UNVERIFIED | New | docker_workspace.py, docker_workspace.js, runtime.py; local daemon access required |
| DOCKER-013 | ports | IMPLEMENTED_UNVERIFIED | New | docker_workspace.py, docker_workspace.js, runtime.py; local daemon access required |
| SSH-001 | connections | IMPLEMENTED_UNVERIFIED | New | ssh_workspace.py, ssh_remote.py, ssh_workspace.js; OpenSSH known_hosts and keys; file editing requires remote Python 3 |
| SSH-002 | key authentication | IMPLEMENTED_UNVERIFIED | New | ssh_workspace.py, ssh_remote.py, ssh_workspace.js; OpenSSH known_hosts and keys; file editing requires remote Python 3 |
| SSH-003 | remote browsing | IMPLEMENTED_UNVERIFIED | New | ssh_workspace.py, ssh_remote.py, ssh_workspace.js; OpenSSH known_hosts and keys; file editing requires remote Python 3 |
| SSH-004 | remote editing | IMPLEMENTED_UNVERIFIED | New | ssh_workspace.py, ssh_remote.py, ssh_workspace.js; OpenSSH known_hosts and keys; file editing requires remote Python 3 |
| SSH-005 | remote terminal | IMPLEMENTED_UNVERIFIED | New | ssh_workspace.py, ssh_remote.py, ssh_workspace.js; OpenSSH known_hosts and keys; file editing requires remote Python 3 |
| SSH-006 | remote commands | IMPLEMENTED_UNVERIFIED | New | ssh_workspace.py, ssh_remote.py, ssh_workspace.js; OpenSSH known_hosts and keys; file editing requires remote Python 3 |
| SSH-007 | sessions | IMPLEMENTED_UNVERIFIED | New | ssh_workspace.py, ssh_remote.py, ssh_workspace.js; OpenSSH known_hosts and keys; file editing requires remote Python 3 |
| SSH-008 | profiles | IMPLEMENTED_UNVERIFIED | New | ssh_workspace.py, ssh_remote.py, ssh_workspace.js; OpenSSH known_hosts and keys; file editing requires remote Python 3 |
| SSH-009 | recovery | IMPLEMENTED_UNVERIFIED | New | ssh_workspace.py, ssh_remote.py, ssh_workspace.js; OpenSSH known_hosts and keys; file editing requires remote Python 3 |
| SSH-010 | host key validation | IMPLEMENTED_UNVERIFIED | New | ssh_workspace.py, ssh_remote.py, ssh_workspace.js; OpenSSH known_hosts and keys; file editing requires remote Python 3 |
| SQL-001 | SQLite | VERIFIED | New | Chromium browses an actual SQLite fixture database and displays persisted query results |
| SQL-002 | PostgreSQL | IMPLEMENTED_UNVERIFIED | New | network_databases.py, network_databases.js, credentials.py; optional SQL drivers and TLS-verified servers |
| SQL-003 | MySQL | IMPLEMENTED_UNVERIFIED | New | network_databases.py, network_databases.js, credentials.py; optional SQL drivers and TLS-verified servers |
| SQL-004 | profiles | IMPLEMENTED_UNVERIFIED | New | network_databases.py, network_databases.js, credentials.py; optional SQL drivers and TLS-verified servers |
| SQL-005 | secure credentials | IMPLEMENTED_UNVERIFIED | New | network_databases.py, network_databases.js, credentials.py; optional SQL drivers and TLS-verified servers |
| SQL-006 | database browser | VERIFIED | New | Chromium SQLite explorer plus real schema, plan, cancellation, pagination, confirmed transactions, rollback and database interchange fixtures |
| SQL-007 | schemas | IMPLEMENTED_UNVERIFIED | New | network_databases.py, network_databases.js, credentials.py; optional SQL drivers and TLS-verified servers |
| SQL-008 | tables | VERIFIED | New | Chromium browses an actual SQLite fixture database and displays persisted query results |
| SQL-009 | columns | VERIFIED | New | Chromium SQLite explorer plus real schema, plan, cancellation, pagination, confirmed transactions, rollback and database interchange fixtures |
| SQL-010 | indexes | VERIFIED | New | Chromium SQLite explorer plus real schema, plan, cancellation, pagination, confirmed transactions, rollback and database interchange fixtures |
| SQL-011 | foreign keys | VERIFIED | New | Chromium SQLite explorer plus real schema, plan, cancellation, pagination, confirmed transactions, rollback and database interchange fixtures |
| SQL-012 | editor | IMPLEMENTED_UNVERIFIED | New | Read-only SQLite service and explorer; focused fixture checks only |
| SQL-013 | autocomplete | IMPLEMENTED_UNVERIFIED | New | Read-only SQLite service and explorer; focused fixture checks only |
| SQL-014 | query execution | VERIFIED | New | Chromium browses an actual SQLite fixture database and displays persisted query results |
| SQL-015 | history | IMPLEMENTED_UNVERIFIED | New | Read-only SQLite service and explorer; focused fixture checks only |
| SQL-016 | saved queries | IMPLEMENTED_UNVERIFIED | New | Read-only SQLite service and explorer; focused fixture checks only |
| SQL-017 | cancellation | VERIFIED | New | Chromium SQLite explorer plus real schema, plan, cancellation, pagination, confirmed transactions, rollback and database interchange fixtures |
| SQL-018 | pagination | VERIFIED | New | Chromium SQLite explorer plus real schema, plan, cancellation, pagination, confirmed transactions, rollback and database interchange fixtures |
| SQL-019 | record editing | VERIFIED | New | Chromium SQLite explorer plus real schema, plan, cancellation, pagination, confirmed transactions, rollback and database interchange fixtures |
| SQL-020 | transactions | VERIFIED | New | Chromium SQLite explorer plus real schema, plan, cancellation, pagination, confirmed transactions, rollback and database interchange fixtures |
| SQL-021 | plans | VERIFIED | New | Chromium SQLite explorer plus real schema, plan, cancellation, pagination, confirmed transactions, rollback and database interchange fixtures |
| SQL-022 | CSV export | IMPLEMENTED_UNVERIFIED | New | Read-only SQLite service and explorer; focused fixture checks only |
| SQL-023 | JSON export | IMPLEMENTED_UNVERIFIED | New | Read-only SQLite service and explorer; focused fixture checks only |
| SQL-024 | import | VERIFIED | New | Chromium SQLite explorer plus real schema, plan, cancellation, pagination, confirmed transactions, rollback and database interchange fixtures |
| SQL-025 | database export | VERIFIED | New | Chromium SQLite explorer plus real schema, plan, cancellation, pagination, confirmed transactions, rollback and database interchange fixtures |
| SQL-026 | read-only | VERIFIED | New | Chromium SQLite explorer plus real schema, plan, cancellation, pagination, confirmed transactions, rollback and database interchange fixtures |
| SQL-027 | ER diagrams | IMPLEMENTED_UNVERIFIED | New | sqlite_mutations.py, sqlite_mutations.js, sqlite_explorer.js |
| SQL-028 | multiple connections | IMPLEMENTED_UNVERIFIED | New | network_databases.py, network_databases.js, credentials.py; optional SQL drivers and TLS-verified servers |
| SQL-029 | destructive confirmation | VERIFIED | New | Chromium SQLite explorer plus real schema, plan, cancellation, pagination, confirmed transactions, rollback and database interchange fixtures |
| HTTP-001 | GET | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-002 | POST | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-003 | PUT | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-004 | PATCH | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-005 | DELETE | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-006 | HEAD | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-007 | OPTIONS | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-008 | headers | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-009 | query parameters | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-010 | JSON | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-011 | forms | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-012 | multipart | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-013 | binary | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-014 | basic auth | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-015 | bearer auth | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-016 | API keys | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-017 | OAuth | IMPLEMENTED_UNVERIFIED | New | http_workspace.js, http_workspace.py, http_transport.py, http_collections.py |
| HTTP-018 | collections | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-019 | folders | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-020 | environments | IMPLEMENTED_UNVERIFIED | New | http_workspace.js, http_workspace.py, http_transport.py, http_collections.py |
| HTTP-021 | secrets | VERIFIED | New | Save and export tests redact designated credentials in headers, URL parameters and structured bodies while preserving variable references |
| HTTP-022 | history | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-023 | formatting | IMPLEMENTED_UNVERIFIED | New | http_workspace.js, http_workspace.py, http_transport.py, http_collections.py |
| HTTP-024 | response headers | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-025 | timing | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-026 | size | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-027 | cookies | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-028 | cancel | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-029 | timeouts | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-030 | TLS validation | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-031 | WebSockets | IMPLEMENTED_UNVERIFIED | New | http_websocket.js |
| HTTP-032 | WebSocket history | IMPLEMENTED_UNVERIFIED | New | http_websocket.js |
| HTTP-033 | GraphQL queries | IMPLEMENTED_UNVERIFIED | New | http_workspace.js, http_workspace.py, http_transport.py, http_collections.py |
| HTTP-034 | GraphQL mutations | IMPLEMENTED_UNVERIFIED | New | http_workspace.js, http_workspace.py, http_transport.py, http_collections.py |
| HTTP-035 | subscriptions | IMPLEMENTED_UNVERIFIED | New | http_websocket.js |
| HTTP-036 | schema | IMPLEMENTED_UNVERIFIED | New | http_workspace.js, http_workspace.py, http_transport.py, http_collections.py |
| HTTP-037 | OpenAPI | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-038 | Postman import | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-039 | Postman export | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-040 | cURL import | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-041 | cURL export | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| HTTP-042 | collection runner | IMPLEMENTED_UNVERIFIED | New | http_workspace.js, http_workspace.py, http_transport.py, http_collections.py |
| HTTP-043 | assertions | VERIFIED | New | HTTP wire exchange, authenticated requests, TLS and interchange tests in test_http_workspace_protocol.py |
| NOTEBOOK-001 | IPYNB | VERIFIED | New | Chromium opens saved rich outputs and round-trips IPYNB autosave, checkpoint, restoration, and download |
| NOTEBOOK-002 | Markdown cells | VERIFIED | New | Chromium opens saved rich outputs and round-trips IPYNB autosave, checkpoint, restoration, and download |
| NOTEBOOK-003 | code cells | VERIFIED | New | Chromium opens saved rich outputs and round-trips IPYNB autosave, checkpoint, restoration, and download |
| NOTEBOOK-004 | run cell | IMPLEMENTED_UNVERIFIED | New | notebook_store.py, notebook_kernel.py, notebook_workspace.py, notebook_workspace.js; execution requires optional Jupyter support |
| NOTEBOOK-005 | run all | IMPLEMENTED_UNVERIFIED | New | notebook_store.py, notebook_kernel.py, notebook_workspace.py, notebook_workspace.js; execution requires optional Jupyter support |
| NOTEBOOK-006 | run selection | IMPLEMENTED_UNVERIFIED | New | notebook_store.py, notebook_kernel.py, notebook_workspace.py, notebook_workspace.js; execution requires optional Jupyter support |
| NOTEBOOK-007 | kernel discovery | IMPLEMENTED_UNVERIFIED | New | notebook_store.py, notebook_kernel.py, notebook_workspace.py, notebook_workspace.js; execution requires optional Jupyter support |
| NOTEBOOK-008 | kernel selection | IMPLEMENTED_UNVERIFIED | New | notebook_store.py, notebook_kernel.py, notebook_workspace.py, notebook_workspace.js; execution requires optional Jupyter support |
| NOTEBOOK-009 | restart | IMPLEMENTED_UNVERIFIED | New | notebook_store.py, notebook_kernel.py, notebook_workspace.py, notebook_workspace.js; execution requires optional Jupyter support |
| NOTEBOOK-010 | interrupt | IMPLEMENTED_UNVERIFIED | New | notebook_store.py, notebook_kernel.py, notebook_workspace.py, notebook_workspace.js; execution requires optional Jupyter support |
| NOTEBOOK-011 | counters | IMPLEMENTED_UNVERIFIED | New | notebook_store.py, notebook_kernel.py, notebook_workspace.py, notebook_workspace.js; execution requires optional Jupyter support |
| NOTEBOOK-012 | stdout | IMPLEMENTED_UNVERIFIED | New | notebook_store.py, notebook_kernel.py, notebook_workspace.py, notebook_workspace.js; execution requires optional Jupyter support |
| NOTEBOOK-013 | stderr | IMPLEMENTED_UNVERIFIED | New | notebook_store.py, notebook_kernel.py, notebook_workspace.py, notebook_workspace.js; execution requires optional Jupyter support |
| NOTEBOOK-014 | rich outputs | VERIFIED | New | Chromium opens saved rich outputs and round-trips IPYNB autosave, checkpoint, restoration, and download |
| NOTEBOOK-015 | images | VERIFIED | New | Chromium opens saved rich outputs and round-trips IPYNB autosave, checkpoint, restoration, and download |
| NOTEBOOK-016 | tables | VERIFIED | New | Chromium opens saved rich outputs and round-trips IPYNB autosave, checkpoint, restoration, and download |
| NOTEBOOK-017 | charts | VERIFIED | New | Chromium opens saved rich outputs and round-trips IPYNB autosave, checkpoint, restoration, and download |
| NOTEBOOK-018 | variables | IMPLEMENTED_UNVERIFIED | New | notebook_store.py, notebook_kernel.py, notebook_workspace.py, notebook_workspace.js; execution requires optional Jupyter support |
| NOTEBOOK-019 | export | VERIFIED | New | Chromium opens saved rich outputs and round-trips IPYNB autosave, checkpoint, restoration, and download |
| NOTEBOOK-020 | autosave | VERIFIED | New | Chromium opens saved rich outputs and round-trips IPYNB autosave, checkpoint, restoration, and download |
| NOTEBOOK-021 | checkpoints | VERIFIED | New | Chromium opens saved rich outputs and round-trips IPYNB autosave, checkpoint, restoration, and download |
| NOTEBOOK-022 | trust prompt | IMPLEMENTED_UNVERIFIED | New | notebook_store.py, notebook_kernel.py, notebook_workspace.py, notebook_workspace.js; execution requires optional Jupyter support |
| PROJECT-001 | multiple projects | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-002 | dashboards | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-003 | tasks | VERIFIED | New | Chromium creates a persisted task and sees it on the board |
| PROJECT-004 | subtasks | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PROJECT-005 | priority | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PROJECT-006 | status | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PROJECT-007 | assignment | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PROJECT-008 | labels | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PROJECT-009 | milestones | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-010 | due dates | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PROJECT-011 | start dates | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PROJECT-012 | recurrence | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PROJECT-013 | dependencies | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PROJECT-014 | dependency visualization | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-015 | critical path | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-016 | Kanban | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-017 | Gantt | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-018 | timeline | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-019 | calendar | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-020 | sprints | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-021 | backlogs | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-022 | sprint planning | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-023 | sprint goals | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-024 | points | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PROJECT-025 | burndown | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-026 | velocity | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-027 | progress | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-028 | templates | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-029 | comments | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PROJECT-030 | attachments | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PROJECT-031 | activity | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PROJECT-032 | reminders | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-033 | overdue | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-034 | import | IMPLEMENTED_UNVERIFIED | New | Project store, schedule, editor, and project views; focused checks only |
| PROJECT-035 | export | VERIFIED | New | Persisted task fields, cycle rejection, monthly recurrence, comments, attachments and exported records |
| PRODUCT-001 | time tracking | VERIFIED | New | Chromium starts, pauses, resumes and stops a tracked timer |
| PRODUCT-002 | project time | VERIFIED | New | Persisted project and task time, report overlap using different UTC offsets |
| PRODUCT-003 | task time | VERIFIED | New | Persisted project and task time, report overlap using different UTC offsets |
| PRODUCT-004 | manual entries | VERIFIED | New | Persisted project and task time, report overlap using different UTC offsets |
| PRODUCT-005 | pause | VERIFIED | New | Chromium starts, pauses, resumes and stops a tracked timer |
| PRODUCT-006 | resume | VERIFIED | New | Chromium starts, pauses, resumes and stops a tracked timer |
| PRODUCT-007 | Pomodoro | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PRODUCT-008 | focus durations | IMPLEMENTED_UNVERIFIED | Improved | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-009 | break durations | IMPLEMENTED_UNVERIFIED | Improved | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-010 | habit tracker | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-011 | habit streaks | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-012 | habit calendars | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-013 | goals | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-014 | milestones | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-015 | daily planner | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-016 | weekly planner | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-017 | monthly planner | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-018 | reminders | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PRODUCT-019 | recurring reminders | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-020 | dashboards | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-021 | widgets | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-022 | daily reports | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-023 | weekly reports | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-024 | monthly reports | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-025 | export | IMPLEMENTED_UNVERIFIED | New | Productivity store, local reminders, and productivity views; focused checks only |
| PRODUCT-026 | timezone correctness | VERIFIED | New | Persisted project and task time, report overlap using different UTC offsets |
| FINANCE-001 | dashboard | IMPLEMENTED_UNVERIFIED | New | Finance and invoice stores and workspace views; focused checks only |
| FINANCE-002 | income | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-003 | expenses | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-004 | categories | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-005 | accounts | VERIFIED | New | Chromium creates a vault account and a numbered invoice |
| FINANCE-006 | balances | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-007 | transfers | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-008 | monthly budgets | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-009 | budget categories | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-010 | recurrence | IMPLEMENTED_UNVERIFIED | New | Finance and invoice stores and workspace views; focused checks only |
| FINANCE-011 | savings | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-012 | search | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-013 | filters | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-014 | charts | IMPLEMENTED_UNVERIFIED | New | Finance and invoice stores and workspace views; focused checks only |
| FINANCE-015 | cash flow | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-016 | daily reports | IMPLEMENTED_UNVERIFIED | New | Finance and invoice stores and workspace views; focused checks only |
| FINANCE-017 | weekly reports | IMPLEMENTED_UNVERIFIED | New | Finance and invoice stores and workspace views; focused checks only |
| FINANCE-018 | monthly reports | IMPLEMENTED_UNVERIFIED | New | Finance and invoice stores and workspace views; focused checks only |
| FINANCE-019 | CSV import | IMPLEMENTED_UNVERIFIED | New | Finance and invoice stores and workspace views; focused checks only |
| FINANCE-020 | CSV export | IMPLEMENTED_UNVERIFIED | New | Finance and invoice stores and workspace views; focused checks only |
| FINANCE-021 | receipt attachments | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-022 | invoice generator | VERIFIED | New | Chromium creates a vault account and a numbered invoice |
| FINANCE-023 | invoice templates | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-024 | customers | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-025 | items | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-026 | discounts | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-027 | taxes | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-028 | numbering | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-029 | payments | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-030 | outstanding balances | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| FINANCE-031 | PDF invoices | IMPLEMENTED_UNVERIFIED | New | Finance and invoice stores and workspace views; focused checks only |
| FINANCE-032 | decimal totals | VERIFIED | New | Persisted ledger and invoice integration tests with exact minor-unit and attachment assertions |
| CRM-001 | clients | VERIFIED | New | Chromium creates a client and confirms it appears in the CRM list |
| CRM-002 | contacts | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-003 | companies | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-004 | pipeline | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-005 | leads | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-006 | deals | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-007 | stages | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-008 | notes | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-009 | communications | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-010 | follow-ups | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-011 | tasks | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-012 | documents | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-013 | projects | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-014 | invoices | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-015 | revenue | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-016 | dashboards | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-017 | reports | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-018 | import | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-019 | export | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-020 | search | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CRM-021 | editing | IMPLEMENTED_UNVERIFIED | New | crm_store.py, crm_workspace.js, crm_editor.js, productivity_store.py |
| CAPTURE-001 | screen recording | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-002 | window recording | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-003 | region recording | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-004 | microphone audio | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-005 | system audio | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-006 | pause | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-007 | resume | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-008 | duration | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-009 | recording export | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-010 | fullscreen screenshots | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-011 | window screenshots | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-012 | region screenshots | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-013 | crop | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-014 | arrows | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-015 | rectangles | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-016 | circles | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-017 | text | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-018 | highlight | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-019 | blur | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-020 | pixelate | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-021 | redact | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-022 | undo | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-023 | redo | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-024 | clipboard | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-025 | save | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-026 | attachments | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| CAPTURE-027 | capture consent | IMPLEMENTED_UNVERIFIED | New | mac_capture.py, capture_editor.js, capture_recording.js, capture_workspace.js; macOS or browser screen capture permission required; pause and resume provided by browser recorder |
| MAC-001 | quick notes | IMPLEMENTED_UNVERIFIED | Existing | Existing macOS-specific source inspected |
| MAC-002 | global shortcuts | IMPLEMENTED_UNVERIFIED | Existing | Existing macOS-specific source inspected |
| MAC-003 | menu bar | IMPLEMENTED_UNVERIFIED | Existing | Existing macOS-specific source inspected |
| MAC-004 | notifications | IMPLEMENTED_UNVERIFIED | Existing | Existing macOS-specific source inspected |
| MAC-005 | Keychain | IMPLEMENTED_UNVERIFIED | New | credentials.py, runtime.py, plugins.js |
| MAC-006 | Touch ID | IMPLEMENTED_UNVERIFIED | New | native/main.swift, native/system.swift, native/Info.plist.template, workspace_preferences.js; Touch ID hardware and registered app bundle required |
| MAC-007 | Share Sheet | IMPLEMENTED_UNVERIFIED | New | native/main.swift, native/system.swift, native/Info.plist.template, workspace_preferences.js; Touch ID hardware and registered app bundle required |
| MAC-008 | share extensions | IMPLEMENTED_UNVERIFIED | New | Share app extension and Inbox integration require a signed app group |
| MAC-009 | URL schemes | IMPLEMENTED_UNVERIFIED | New | native/main.swift, native/system.swift, native/Info.plist.template, workspace_preferences.js; Touch ID hardware and registered app bundle required |
| MAC-010 | Universal Links | BLOCKED | Open | App-side handler and signing entitlements implemented; requires provisioned domain and hosted AASA |
| MAC-011 | file dialogs | IMPLEMENTED_UNVERIFIED | Existing | Existing macOS-specific source inspected |
| MAC-012 | Finder | IMPLEMENTED_UNVERIFIED | Existing | Existing macOS-specific source inspected |
| MAC-013 | drag and drop | IMPLEMENTED_UNVERIFIED | Existing | Existing macOS-specific source inspected |
| MAC-014 | menus | IMPLEMENTED_UNVERIFIED | Existing | Existing macOS-specific source inspected |
| MAC-015 | Dock | IMPLEMENTED_UNVERIFIED | Existing | Existing macOS-specific source inspected |
| MAC-016 | windows | IMPLEMENTED_UNVERIFIED | Existing | Existing macOS-specific source inspected |
| MAC-017 | permission handling | IMPLEMENTED_UNVERIFIED | Existing | Existing macOS-specific source inspected |
| SYNC-001 | provider architecture | IMPLEMENTED_UNVERIFIED | New | Filesystem synchronization provider and workspace; focused fixture checks only |
| SYNC-002 | filesystem | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-003 | iCloud | IMPLEMENTED_UNVERIFIED | New | local_sync.py, sync_transport.py, sync_git.py, sync_peer.py, sync_workspace.js; optional Fernet support for remote snapshot transport |
| SYNC-004 | WebDAV | IMPLEMENTED_UNVERIFIED | New | local_sync.py, sync_transport.py, sync_git.py, sync_peer.py, sync_workspace.js; optional Fernet support for remote snapshot transport |
| SYNC-005 | peer-to-peer | IMPLEMENTED_UNVERIFIED | New | local_sync.py, sync_transport.py, sync_git.py, sync_peer.py, sync_workspace.js; optional Fernet support for remote snapshot transport |
| SYNC-006 | Git provider | IMPLEMENTED_UNVERIFIED | New | local_sync.py, sync_transport.py, sync_git.py, sync_peer.py, sync_workspace.js; optional Fernet support for remote snapshot transport |
| SYNC-007 | manual | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-008 | automatic | IMPLEMENTED_UNVERIFIED | New | Filesystem synchronization provider and workspace; focused fixture checks only |
| SYNC-009 | incremental | IMPLEMENTED_UNVERIFIED | New | Filesystem synchronization provider and workspace; focused fixture checks only |
| SYNC-010 | watching | IMPLEMENTED_UNVERIFIED | New | local_sync.py, sync_transport.py, sync_git.py, sync_peer.py, sync_workspace.js; optional Fernet support for remote snapshot transport |
| SYNC-011 | change tracking | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-012 | attachments | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-013 | conflict detection | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-014 | conflict resolution | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-015 | offline | IMPLEMENTED_UNVERIFIED | New | Filesystem synchronization provider and workspace; focused fixture checks only |
| SYNC-016 | resume | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-017 | retry | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-018 | history | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-019 | status | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-020 | selective sync | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-021 | integrity | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-022 | versions | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-023 | deletions | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-024 | devices | VERIFIED | New | Executed real files under conflict, retry, restore, selectivity, deletion, integrity and retained device identity |
| SYNC-025 | encryption | IMPLEMENTED_UNVERIFIED | New | local_sync.py, sync_transport.py, sync_git.py, sync_peer.py, sync_workspace.js; optional Fernet support for remote snapshot transport |
| SYNC-026 | authenticated transport | IMPLEMENTED_UNVERIFIED | New | local_sync.py, sync_transport.py, sync_git.py, sync_peer.py, sync_workspace.js; optional Fernet support for remote snapshot transport |
| COLLAB-001 | shared workspace | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py and workspace UI |
| COLLAB-002 | notes | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-003 | CRDT editing | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-004 | cursors | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-005 | presence | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| COLLAB-006 | identity | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-007 | invitations | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-008 | permissions | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-009 | owner | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| COLLAB-010 | admin | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-011 | editor | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| COLLAB-012 | commenter | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-013 | viewer | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| COLLAB-014 | comments | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| COLLAB-015 | approval | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-016 | reviews | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-017 | approval history | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-018 | audit log | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-019 | offline edits | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-020 | offline conflict resolution | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-021 | reconnect | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-022 | reconciliation | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-023 | persistent CRDT | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-024 | backend authorization | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-025 | Markdown serialization | IMPLEMENTED_UNVERIFIED | New | collaboration_store.py, collaboration_crdt.py, collaboration_http.py, collaboration_client.js, collaboration_workspace.js; optional pycrdt and HTTPS certificate required for remote clients |
| COLLAB-026 | owner-tool isolation | VERIFIED | Existing | Test report / benchmark report |
| COLLAB-027 | ordering tests | IMPLEMENTED_UNVERIFIED | New | CRDT ordering, duplicate delivery and reconnection integration tests |
| PLATFORM-001 | filesystem interface | IMPLEMENTED_UNVERIFIED | New | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-002 | credential interface | IMPLEMENTED_UNVERIFIED | New | CredentialStore protocol and macOS adapter in credentials.py |
| PLATFORM-003 | notifications interface | IMPLEMENTED_UNVERIFIED | New | desktop_platform.py and vault_watcher.py; platform-aware notifications, process API, watcher fallback, and folder selection |
| PLATFORM-004 | clipboard interface | IMPLEMENTED_UNVERIFIED | New | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-005 | shortcut interface | IMPLEMENTED_UNVERIFIED | New | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-006 | window interface | IMPLEMENTED_UNVERIFIED | New | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-007 | capture interface | IMPLEMENTED_UNVERIFIED | New | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-008 | update interface | IMPLEMENTED_UNVERIFIED | New | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-009 | process interface | IMPLEMENTED_UNVERIFIED | New | desktop_platform.py and vault_watcher.py; platform-aware notifications, process API, watcher fallback, and folder selection |
| PLATFORM-010 | watcher interface | IMPLEMENTED_UNVERIFIED | New | desktop_platform.py and vault_watcher.py; platform-aware notifications, process API, watcher fallback, and folder selection |
| PLATFORM-011 | auth interface | IMPLEMENTED_UNVERIFIED | New | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-012 | file dialog interface | IMPLEMENTED_UNVERIFIED | New | desktop_platform.py and vault_watcher.py; platform-aware notifications, process API, watcher fallback, and folder selection |
| PLATFORM-013 | Windows verification | BLOCKED | Open | Portable archive built on macOS; target Windows runner needed |
| PLATFORM-014 | Linux verification | BLOCKED | Open | Portable archive built on macOS; target Linux runner needed |
| PLATFORM-015 | mobile browsing | IMPLEMENTED_UNVERIFIED | New | mobile_workspace.py, collaboration_http.py, mobile_client.js, mobile_sw.js; installable mobile web client requires a scoped HTTPS endpoint |
| PLATFORM-016 | mobile editing | IMPLEMENTED_UNVERIFIED | New | mobile_workspace.py, collaboration_http.py, mobile_client.js, mobile_sw.js; installable mobile web client requires a scoped HTTPS endpoint |
| PLATFORM-017 | mobile preview | IMPLEMENTED_UNVERIFIED | New | mobile_workspace.py, collaboration_http.py, mobile_client.js, mobile_sw.js; installable mobile web client requires a scoped HTTPS endpoint |
| PLATFORM-018 | mobile search | IMPLEMENTED_UNVERIFIED | New | mobile_workspace.py, collaboration_http.py, mobile_client.js, mobile_sw.js; installable mobile web client requires a scoped HTTPS endpoint |
| PLATFORM-019 | mobile tasks | IMPLEMENTED_UNVERIFIED | New | mobile_workspace.py, collaboration_http.py, mobile_client.js, mobile_sw.js; installable mobile web client requires a scoped HTTPS endpoint |
| PLATFORM-020 | mobile quick notes | IMPLEMENTED_UNVERIFIED | New | mobile_workspace.py, collaboration_http.py, mobile_client.js, mobile_sw.js; installable mobile web client requires a scoped HTTPS endpoint |
| PLATFORM-021 | mobile attachments | IMPLEMENTED_UNVERIFIED | New | mobile_workspace.py, collaboration_http.py, mobile_client.js, mobile_sw.js; installable mobile web client requires a scoped HTTPS endpoint |
| PLATFORM-022 | mobile offline | IMPLEMENTED_UNVERIFIED | New | mobile_workspace.py, collaboration_http.py, mobile_client.js, mobile_sw.js; installable mobile web client requires a scoped HTTPS endpoint |
| PLATFORM-023 | mobile sync | IMPLEMENTED_UNVERIFIED | New | mobile_workspace.py, collaboration_http.py, mobile_client.js, mobile_sw.js; installable mobile web client requires a scoped HTTPS endpoint |
| PLATFORM-024 | mobile conflicts | IMPLEMENTED_UNVERIFIED | New | mobile_workspace.py, collaboration_http.py, mobile_client.js, mobile_sw.js; installable mobile web client requires a scoped HTTPS endpoint |
| PLATFORM-025 | mobile auth | IMPLEMENTED_UNVERIFIED | New | mobile_workspace.py, collaboration_http.py, mobile_client.js, mobile_sw.js; installable mobile web client requires a scoped HTTPS endpoint |
| PLATFORM-026 | shared API contracts | IMPLEMENTED_UNVERIFIED | New | mobile_workspace.py, collaboration_http.py, mobile_client.js, mobile_sw.js; installable mobile web client requires a scoped HTTPS endpoint |
| SEARCH-001 | FTS5 | VERIFIED | New | Test report / benchmark report |
| SEARCH-002 | content | VERIFIED | New | Test report / benchmark report |
| SEARCH-003 | filenames | VERIFIED | New | Test report / benchmark report |
| SEARCH-004 | metadata | VERIFIED | New | Test report / benchmark report |
| SEARCH-005 | tags | VERIFIED | New | Test report / benchmark report |
| SEARCH-006 | headings | VERIFIED | New | Test report / benchmark report |
| SEARCH-007 | attachments | IMPLEMENTED_UNVERIFIED | New | search.py, vault_watcher.py, notes.js; supported text attachments and kqueue with polling fallback |
| SEARCH-008 | prefix | VERIFIED | New | Test report / benchmark report |
| SEARCH-009 | phrase | VERIFIED | New | Test report / benchmark report |
| SEARCH-010 | Boolean | VERIFIED | New | Test report / benchmark report |
| SEARCH-011 | folder filter | VERIFIED | New | Test report / benchmark report |
| SEARCH-012 | date filter | IMPLEMENTED_UNVERIFIED | New | FTS5 service and switcher; focused fixture checks only |
| SEARCH-013 | file-type filter | IMPLEMENTED_UNVERIFIED | New | search.py, vault_watcher.py, notes.js; supported text attachments and kqueue with polling fallback |
| SEARCH-014 | highlighting | IMPLEMENTED_UNVERIFIED | New | FTS5 service and switcher; focused fixture checks only |
| SEARCH-015 | snippets | VERIFIED | New | Test report / benchmark report |
| SEARCH-016 | ranking | VERIFIED | New | Test report / benchmark report |
| SEARCH-017 | incremental refresh | VERIFIED | New | Test report / benchmark report |
| SEARCH-018 | rebuild | VERIFIED | New | Test report / benchmark report |
| SEARCH-019 | consistency check | VERIFIED | New | Corrupt index and consistency check recovered 2,000 notes |
| SEARCH-020 | background indexing | IMPLEMENTED_UNVERIFIED | New | search.py, vault_watcher.py, notes.js; supported text attachments and kqueue with polling fallback |
| SEARCH-021 | watcher | IMPLEMENTED_UNVERIFIED | New | search.py, vault_watcher.py, notes.js; supported text attachments and kqueue with polling fallback |
| SEARCH-022 | external file changes | VERIFIED | New | Test report / benchmark report |
| SEARCH-023 | search UI | VERIFIED | New | Test report / benchmark report |
| PERF-001 | scheduler | IMPLEMENTED_UNVERIFIED | New | background_jobs.py, workspace_preferences.js, runtime.py; durable queue, cancellation checkpoints and event subscribers |
| PERF-002 | queues | IMPLEMENTED_UNVERIFIED | New | background_jobs.py, workspace_preferences.js, runtime.py; durable queue, cancellation checkpoints and event subscribers |
| PERF-003 | cancellation | IMPLEMENTED_UNVERIFIED | New | background_jobs.py, workspace_preferences.js, runtime.py; durable queue, cancellation checkpoints and event subscribers |
| PERF-004 | progress | IMPLEMENTED_UNVERIFIED | New | background_jobs.py, workspace_preferences.js, runtime.py; durable queue, cancellation checkpoints and event subscribers |
| PERF-005 | priorities | IMPLEMENTED_UNVERIFIED | New | background_jobs.py, workspace_preferences.js, runtime.py; durable queue, cancellation checkpoints and event subscribers |
| PERF-006 | retry | IMPLEMENTED_UNVERIFIED | New | background_jobs.py, workspace_preferences.js, runtime.py; durable queue, cancellation checkpoints and event subscribers |
| PERF-007 | recovery | IMPLEMENTED_UNVERIFIED | New | background_jobs.py, workspace_preferences.js, runtime.py; durable queue, cancellation checkpoints and event subscribers |
| PERF-008 | event bus | IMPLEMENTED_UNVERIFIED | New | background_jobs.py, workspace_preferences.js, runtime.py; durable queue, cancellation checkpoints and event subscribers |
| PERF-009 | watch debounce | IMPLEMENTED_UNVERIFIED | New | vault_watcher.py |
| PERF-010 | lazy modules | IMPLEMENTED_UNVERIFIED | New | lazy_workspaces.js, workspace_preferences.js, workspace.css, storage.py; on-demand workspaces, visual virtualization and bounded cache invalidation |
| PERF-011 | lazy assets | IMPLEMENTED_UNVERIFIED | New | lazy_workspaces.js, workspace_preferences.js, workspace.css, storage.py; on-demand workspaces, visual virtualization and bounded cache invalidation |
| PERF-012 | virtual lists | IMPLEMENTED_UNVERIFIED | New | lazy_workspaces.js, workspace_preferences.js, workspace.css, storage.py; on-demand workspaces, visual virtualization and bounded cache invalidation |
| PERF-013 | virtual sheets | IMPLEMENTED_UNVERIFIED | New | sheet_grid.js |
| PERF-014 | virtual notes | IMPLEMENTED_UNVERIFIED | New | lazy_workspaces.js, workspace_preferences.js, workspace.css, storage.py; on-demand workspaces, visual virtualization and bounded cache invalidation |
| PERF-015 | pagination | VERIFIED | New | Chromium search pages exercised with 35 matches |
| PERF-016 | streaming | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PERF-017 | bounded caches | IMPLEMENTED_UNVERIFIED | New | lazy_workspaces.js, workspace_preferences.js, workspace.css, storage.py; on-demand workspaces, visual virtualization and bounded cache invalidation |
| PERF-018 | invalidation | IMPLEMENTED_UNVERIFIED | New | lazy_workspaces.js, workspace_preferences.js, workspace.css, storage.py; on-demand workspaces, visual virtualization and bounded cache invalidation |
| PERF-019 | memory optimization | IMPLEMENTED_UNVERIFIED | New | bounded caches, streaming and virtual rendering, shared canvas history and animation-frame coalescing |
| PERF-020 | CPU optimization | IMPLEMENTED_UNVERIFIED | New | bounded caches, streaming and virtual rendering, shared canvas history and animation-frame coalescing |
| PERF-021 | startup benchmark | VERIFIED | New | Test report / benchmark report |
| PERF-022 | note-open benchmark | VERIFIED | New | Test report / benchmark report |
| PERF-023 | query benchmark | VERIFIED | New | Test report / benchmark report |
| PERF-024 | index tree benchmark | VERIFIED | New | Test report / benchmark report |
| PERF-025 | large note benchmark | VERIFIED | New | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-026 | canvas benchmark | VERIFIED | New | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-027 | formula benchmark | VERIFIED | New | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-028 | memory benchmark | VERIFIED | New | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-029 | CPU benchmark | VERIFIED | New | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-030 | sync benchmark | VERIFIED | New | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-031 | concurrency benchmark | VERIFIED | New | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-032 | crash recovery | IMPLEMENTED_UNVERIFIED | New | workspace_preferences.js, notes.js, local_database.py; bounded browser draft recovery and atomic SQLite migration recovery |
| PERF-033 | autosave | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PERF-034 | journals | IMPLEMENTED_UNVERIFIED | New | workspace_preferences.js, notes.js, local_database.py; bounded browser draft recovery and atomic SQLite migration recovery |
| SEC-001 | loopback binding | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| SEC-002 | session authentication | VERIFIED | Improved | Test report / benchmark report |
| SEC-003 | origin validation | VERIFIED | New | Test report / benchmark report |
| SEC-004 | CSRF header | VERIFIED | Existing | Test report / benchmark report |
| SEC-005 | CSP framing and attachment policy | VERIFIED | New | Test report / benchmark report |
| SEC-006 | session lifecycle | VERIFIED | New | HTTP integration verifies opaque owner cookie issue and revocation; session expiry unit test |
| SEC-007 | validation | IMPLEMENTED_UNVERIFIED | New | owner API validation, Markdown renderer, bounded SQL and escaped UI values |
| SEC-008 | escaping | IMPLEMENTED_UNVERIFIED | New | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-009 | Markdown sanitization | IMPLEMENTED_UNVERIFIED | New | owner API validation, Markdown renderer, bounded SQL and escaped UI values |
| SEC-010 | note path validation | VERIFIED | Improved | Test report / benchmark report |
| SEC-011 | traversal protection | VERIFIED | Improved | Test report / benchmark report |
| SEC-012 | attachment symlink checks | VERIFIED | New | Test report / benchmark report |
| SEC-013 | secure uploads | IMPLEMENTED_UNVERIFIED | New | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-014 | JSON size limit | VERIFIED | New | Test report / benchmark report |
| SEC-015 | archive extraction | IMPLEMENTED_UNVERIFIED | New | vault_backup.py, sync_transport.py; validated archive paths and recoverable backup extraction |
| SEC-016 | command boundary | IMPLEMENTED_UNVERIFIED | New | Owner-only execution routes and argv-based code compilation |
| SEC-017 | SQL parameterization | IMPLEMENTED_UNVERIFIED | New | owner API validation, Markdown renderer, bounded SQL and escaped UI values |
| SEC-018 | XSS protection | IMPLEMENTED_UNVERIFIED | New | owner API validation, Markdown renderer, bounded SQL and escaped UI values |
| SEC-019 | credential storage | IMPLEMENTED_UNVERIFIED | New | owner_sessions.py and credential stores |
| SEC-020 | log redaction | IMPLEMENTED_UNVERIFIED | New | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-021 | temporary files | IMPLEMENTED_UNVERIFIED | New | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-022 | rate limits | IMPLEMENTED_UNVERIFIED | New | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-023 | permissions | IMPLEMENTED_UNVERIFIED | New | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-024 | plugin isolation | IMPLEMENTED_UNVERIFIED | New | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-025 | encrypted sync | IMPLEMENTED_UNVERIFIED | New | sync_transport.py; Fernet authenticated encryption for WebDAV and direct peers |
| SEC-026 | backup security | IMPLEMENTED_UNVERIFIED | New | vault_backup.py, sync_transport.py; validated archive paths and recoverable backup extraction |
| SEC-027 | audit log | IMPLEMENTED_UNVERIFIED | New | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-028 | dependency audit | BLOCKED | Open | pip-audit unavailable and registry/network access restricted |
| PLUGIN-001 | manifest | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-002 | identifier | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PLUGIN-003 | version | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-004 | publisher | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-005 | min version | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-006 | max version | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-007 | dependency declarations | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-008 | permissions | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-009 | entry point | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PLUGIN-010 | lifecycle | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-011 | installation | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-012 | activation | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PLUGIN-013 | deactivation | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PLUGIN-014 | unloading | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-015 | uninstall | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PLUGIN-016 | configuration | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-017 | storage | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PLUGIN-018 | dependencies | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-019 | version management | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-020 | updates | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-021 | error isolation | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-022 | dev mode | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PLUGIN-023 | SDK | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-024 | test utilities | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-025 | note API | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-026 | editor commands | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-027 | themes | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-028 | menus | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-029 | sidebar panels | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-030 | dashboard widgets | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PLUGIN-031 | canvas elements | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-032 | database views | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-033 | reports | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-034 | importers | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-035 | exporters | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-036 | shortcuts | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-037 | workflow actions | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| PLUGIN-038 | events | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PLUGIN-039 | boundary enforcement | IMPLEMENTED_UNVERIFIED | New | package_contract.py, package_registry.py, package_extensions.js, marketplace.js; declarative community packages |
| MARKET-001 | plugins | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-002 | themes | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-003 | workflows | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-004 | templates | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-005 | search | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-006 | categories | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-007 | filters | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-008 | descriptions | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-009 | screenshots | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-010 | versions | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-011 | compatibility | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-012 | dependency resolution | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-013 | install | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-014 | updates | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-015 | rollback | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-016 | uninstall | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-017 | publisher profiles | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-018 | verification | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-019 | integrity | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-020 | signatures | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-021 | scanning | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-022 | warnings | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-023 | reporting | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-024 | local registry | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| MARKET-025 | remote protocol | IMPLEMENTED_UNVERIFIED | New | package_registry.py, package_signing.py, marketplace.js, PLUGIN_SDK.md; HTTPS registries require pinned publisher keys |
| PUBLISH-001 | EPUB | VERIFIED | New | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-002 | book projects | VERIFIED | New | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-003 | chapters | VERIFIED | New | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-004 | ordering | VERIFIED | New | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-005 | metadata | VERIFIED | New | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-006 | author | VERIFIED | New | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-007 | cover | VERIFIED | New | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-008 | contents | VERIFIED | Improved | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-009 | footnotes | VERIFIED | New | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-010 | bibliography | VERIFIED | New | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-011 | references | VERIFIED | New | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-012 | images | VERIFIED | Improved | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-013 | PDF | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| PUBLISH-014 | HTML | VERIFIED | Existing | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-015 | Markdown | VERIFIED | Existing | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-016 | DOCX | VERIFIED | Improved | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-017 | presentation | IMPLEMENTED_UNVERIFIED | New | book_store.py, book_markup.py, book_publish.py, book_docx.py, book_workspace.js |
| PUBLISH-018 | templates | IMPLEMENTED_UNVERIFIED | New | book_store.py, book_markup.py, book_publish.py, book_docx.py, book_workspace.js |
| PUBLISH-019 | print layouts | IMPLEMENTED_UNVERIFIED | New | book_store.py, book_markup.py, book_publish.py, book_docx.py, book_workspace.js |
| PUBLISH-020 | page numbers | IMPLEMENTED_UNVERIFIED | New | book_store.py, book_markup.py, book_publish.py, book_docx.py, book_workspace.js |
| PUBLISH-021 | headers | IMPLEMENTED_UNVERIFIED | New | book_store.py, book_markup.py, book_publish.py, book_docx.py, book_workspace.js |
| PUBLISH-022 | footers | IMPLEMENTED_UNVERIFIED | New | book_store.py, book_markup.py, book_publish.py, book_docx.py, book_workspace.js |
| PUBLISH-023 | typography | VERIFIED | New | Chromium book creation and executed EPUB, HTML, Markdown and DOCX round-trip tests |
| PUBLISH-024 | preview | IMPLEMENTED_UNVERIFIED | New | book_store.py, book_markup.py, book_publish.py, book_docx.py, book_workspace.js |
| PUBLISH-025 | EPUB validation | IMPLEMENTED_UNVERIFIED | New | book_store.py, book_markup.py, book_publish.py, book_docx.py, book_workspace.js |
| UI-001 | tokens | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-002 | components | IMPLEMENTED_UNVERIFIED | New | notes.js, workspace_preferences.js and workspace.css; reusable dialogs, keyboard focus, responsive layouts and high-DPI components |
| UI-003 | typography | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-004 | spacing | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-005 | light | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-006 | dark | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-007 | system | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-008 | custom themes | IMPLEMENTED_UNVERIFIED | New | declarative package themes via marketplace.js and package_extensions.js |
| UI-009 | accents | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-010 | resizing | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-011 | panel collapse | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-012 | IDE tabs | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-013 | layouts | IMPLEMENTED_UNVERIFIED | New | workspace_preferences.js, notes.js, workspace.css; persistent layout modes and searchable settings |
| UI-014 | layout persistence | IMPLEMENTED_UNVERIFIED | New | workspace_preferences.js, notes.js, workspace.css; persistent layout modes and searchable settings |
| UI-015 | context menus | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-016 | command palette | IMPLEMENTED_UNVERIFIED | New | ide_palette.js and ide.js |
| UI-017 | keyboard navigation | IMPLEMENTED_UNVERIFIED | New | notes.js, workspace_preferences.js and workspace.css; reusable dialogs, keyboard focus, responsive layouts and high-DPI components |
| UI-018 | accessible forms | IMPLEMENTED_UNVERIFIED | New | notes.js, workspace_preferences.js and workspace.css; reusable dialogs, keyboard focus, responsive layouts and high-DPI components |
| UI-019 | tooltips | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-020 | empty states | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-021 | loading | IMPLEMENTED_UNVERIFIED | New | notes.js request state and background job status |
| UI-022 | errors | IMPLEMENTED_UNVERIFIED | New | notes.js request state and background job status |
| UI-023 | progress | IMPLEMENTED_UNVERIFIED | New | notes.js request state and background job status |
| UI-024 | toasts | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-025 | confirmations | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| UI-026 | searchable settings | IMPLEMENTED_UNVERIFIED | New | workspace_preferences.js, notes.js, workspace.css; persistent layout modes and searchable settings |
| UI-027 | responsive | IMPLEMENTED_UNVERIFIED | New | notes.js, workspace_preferences.js and workspace.css; reusable dialogs, keyboard focus, responsive layouts and high-DPI components |
| UI-028 | high DPI | IMPLEMENTED_UNVERIFIED | New | notes.js, workspace_preferences.js and workspace.css; reusable dialogs, keyboard focus, responsive layouts and high-DPI components |
| UI-029 | screen reader | IMPLEMENTED_UNVERIFIED | New | notes.js, workspace_preferences.js and workspace.css; reusable dialogs, keyboard focus, responsive layouts and high-DPI components |
| UI-030 | reduced motion | IMPLEMENTED_UNVERIFIED | New | workspace_preferences.js, notes.js, workspace.css; persistent layout modes and searchable settings |
| DATA-001 | Markdown source of truth | VERIFIED | Existing | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-002 | attachment storage | VERIFIED | Existing | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-003 | derived SQLite schema | VERIFIED | New | Test report / benchmark report |
| DATA-004 | migrations | VERIFIED | New | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-005 | migration history | VERIFIED | New | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-006 | migration backups | VERIFIED | New | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-007 | migration validation | VERIFIED | New | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-008 | transactional migrations | VERIFIED | New | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-009 | foreign keys | VERIFIED | New | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-010 | search indexes | VERIFIED | New | Test report / benchmark report |
| DATA-011 | search unique constraints | VERIFIED | New | Test report / benchmark report |
| DATA-012 | referential integrity | VERIFIED | New | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-013 | atomic text writes | VERIFIED | Improved | Test report / benchmark report |
| DATA-014 | concurrent writes | IMPLEMENTED_UNVERIFIED | New | storage.py, runtime.py, synced_blocks.py, collaboration_store.py and mobile_workspace.py; serialized app note mutations and optimistic revisions |
| DATA-015 | integrity checks | VERIFIED | New | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-016 | backup | VERIFIED | Existing | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-017 | restore | VERIFIED | Existing | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-018 | interrupted writes | VERIFIED | New | Atomic write interruption and rebuild integration tests; TEST_REPORT.md |
| DATA-019 | derived index recovery | VERIFIED | New | Atomic write interruption and rebuild integration tests; TEST_REPORT.md |
| DATA-020 | backward-compatible import | IMPLEMENTED_UNVERIFIED | New | local_database.py, vault_backup.py, search.py, workspace_preferences.js; transactional schema history and private recovery copies |
| BUILD-001 | reproducible dependencies | IMPLEMENTED_UNVERIFIED | New | versioned release metadata and pinned developer dependency installation |
| BUILD-002 | versions | IMPLEMENTED_UNVERIFIED | New | versioned release metadata and pinned developer dependency installation |
| BUILD-003 | macOS development build | VERIFIED | Existing | Test report / benchmark report |
| BUILD-004 | production build | IMPLEMENTED_UNVERIFIED | New | release_update.py, scripts/release.py, release.json, and repository workflows; release configuration and platform execution pending |
| BUILD-005 | automated tests | VERIFIED | New | Test report / benchmark report |
| BUILD-006 | Ruff execution | BLOCKED | Open | Ruff unavailable and registry/network access restricted |
| BUILD-007 | type checker execution | BLOCKED | Open | mypy unavailable and registry/network access restricted |
| BUILD-008 | pytest execution | BLOCKED | Open | pytest unavailable and registry/network access restricted; unittest executed |
| BUILD-009 | bundle validation | VERIFIED | Existing | Test report / benchmark report |
| BUILD-010 | semantic version | VERIFIED | New | OpenSSL signed-manifest, artifact digest, reversible bundle swap, and portable archive tests |
| BUILD-011 | update checks | IMPLEMENTED_UNVERIFIED | Existing | Existing source inspected |
| BUILD-012 | release manifests | VERIFIED | New | OpenSSL signed-manifest, artifact digest, reversible bundle swap, and portable archive tests |
| BUILD-013 | artifact checksums | VERIFIED | New | OpenSSL signed-manifest, artifact digest, reversible bundle swap, and portable archive tests |
| BUILD-014 | secure updates | IMPLEMENTED_UNVERIFIED | New | release_update.py, scripts/release.py, release.json, and repository workflows; release configuration and platform execution pending |
| BUILD-015 | signed updates | VERIFIED | New | OpenSSL signed-manifest, artifact digest, reversible bundle swap, and portable archive tests |
| BUILD-016 | update validation | IMPLEMENTED_UNVERIFIED | New | release_update.py, scripts/release.py, release.json, and repository workflows; release configuration and platform execution pending |
| BUILD-017 | rollback | VERIFIED | New | OpenSSL signed-manifest, artifact digest, reversible bundle swap, and portable archive tests |
| BUILD-018 | official signing | BLOCKED | Open | Signing build path implemented; Keychain returned zero valid distribution identities |
| BUILD-019 | notarization | BLOCKED | Open | Submission and stapling implemented; Apple notary profile, identity and network are required |
| BUILD-020 | Windows packaging | VERIFIED | New | OpenSSL signed-manifest, artifact digest, reversible bundle swap, and portable archive tests |
| BUILD-021 | Linux packaging | VERIFIED | New | OpenSSL signed-manifest, artifact digest, reversible bundle swap, and portable archive tests |
| BUILD-022 | CI | IMPLEMENTED_UNVERIFIED | New | release_update.py, scripts/release.py, release.json, and repository workflows; release configuration and platform execution pending |
| BUILD-023 | CD | IMPLEMENTED_UNVERIFIED | New | release_update.py, scripts/release.py, release.json, and repository workflows; release configuration and platform execution pending |
| TEST-001 | storage regression | VERIFIED | New | Test report / benchmark report |
| TEST-002 | HTTP handler integration | VERIFIED | New | Test report / benchmark report |
| TEST-003 | SQLite integration | VERIFIED | New | Test report / benchmark report |
| TEST-004 | Git integration | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-005 | sync integration | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-006 | plugin integration | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-007 | LSP integration | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-008 | browser workflow | VERIFIED | New | Test report / benchmark report |
| TEST-009 | auth tests | VERIFIED | New | Test report / benchmark report |
| TEST-010 | path tests | VERIFIED | New | Test report / benchmark report |
| TEST-011 | concurrent search | VERIFIED | New | Test report / benchmark report |
| TEST-012 | large datasets | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-013 | large notes | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-014 | canvas performance | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-015 | memory tests | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-016 | crash tests | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-017 | interruption tests | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-018 | corrupt index tests | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-019 | migration failure | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-020 | network failure | VERIFIED | New | Executed HTTP protocol disconnect and cleanup over a real connected socket pair |
| TEST-021 | sync failure | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-022 | missing tool tests | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-023 | malformed plugin tests | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-024 | expired credentials | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-025 | process failure | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-026 | concurrent edits | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-027 | disk full | VERIFIED | New | Executed test_extended_workspace.py; TEST_REPORT.md |

## Additional workspaces

| Requirement | Capability | Status | Origin | Evidence or baseline classification |
| --- | --- | --- | --- | --- |
| EXTRA-001 | Project launcher | IMPLEMENTED_UNVERIFIED | New | project_launchpad.py, workspace_developer.js |
| EXTRA-002 | Code snippet manager | IMPLEMENTED_UNVERIFIED | New | workspace_records.py, workspace_records.js, Markdown syntax renderer |
| EXTRA-003 | Environment manager | IMPLEMENTED_UNVERIFIED | New | project_launchpad.py, system credential adapters |
| EXTRA-004 | Port manager | IMPLEMENTED_UNVERIFIED | New | port_inventory.py, existing development job controls |
| EXTRA-005 | Log viewer | IMPLEMENTED_UNVERIFIED | New | development_jobs.py, workspace_developer.js |
| EXTRA-006 | API mock server | IMPLEMENTED_UNVERIFIED | New | mock_workspace.py, workspace_developer.js; loopback listener |
| EXTRA-007 | Deployment dashboard | IMPLEMENTED_UNVERIFIED | New | project_launchpad.py, workspace_developer.js; configured commands and optional health URL |
| EXTRA-008 | Project health dashboard | IMPLEMENTED_UNVERIFIED | New | existing dependency detection, project_launchpad.py; installed local audit tools |
| EXTRA-009 | Prompt library | IMPLEMENTED_UNVERIFIED | New | workspace_records.py, workspace_records.js; versioned local text |
| EXTRA-010 | Codebase context exporter | IMPLEMENTED_UNVERIFIED | New | project_changes.py, workspace_developer.js; selection and local Markdown download |
| EXTRA-011 | Project checkpoints | IMPLEMENTED_UNVERIFIED | New | project_changes.py; bounded selected text snapshots and recovery |
| EXTRA-012 | Patch manager | IMPLEMENTED_UNVERIFIED | New | project_unified_patch.py, project_changes.py; preview and recoverable restore |
| EXTRA-013 | Live browser preview | IMPLEMENTED_UNVERIFIED | New | workspace_developer.js; sandboxed loopback iframe and timed refresh |
| EXTRA-014 | Visual website inspector | IMPLEMENTED_UNVERIFIED | New | project_preview.py, workspace_developer.js; inert project and served HTML |
| EXTRA-015 | Feature implementation tracker | IMPLEMENTED_UNVERIFIED | New | workspace_records.py, workspace_records.js |
| EXTRA-016 | Context file manager | IMPLEMENTED_UNVERIFIED | New | project_changes.py, workspace_developer.js |
| EXTRA-017 | Client portal | IMPLEMENTED_UNVERIFIED | New | professional_services.py, collaboration_store.py and TLS viewer; scoped deliverable snapshots |
| EXTRA-018 | Proposal and contract generator | IMPLEMENTED_UNVERIFIED | New | workspace_records.js; editable Proposal, Contract and NDA outlines and PDF print preview |
| EXTRA-019 | Hourly billing and invoicing | IMPLEMENTED_UNVERIFIED | New | professional_services.py, existing time and invoice services |
| EXTRA-020 | Payment tracker | IMPLEMENTED_UNVERIFIED | New | workspace_professional.js, existing invoice ledger |
| EXTRA-021 | Project quotation calculator | IMPLEMENTED_UNVERIFIED | New | professional_services.py; Decimal currency calculations |
| EXTRA-022 | Portfolio builder | IMPLEMENTED_UNVERIFIED | New | workspace_records.js; multi-project print preview and collection export |
| EXTRA-023 | Job application tracker | IMPLEMENTED_UNVERIFIED | New | workspace_records.py, workspace_records.js |
| EXTRA-024 | ATS-friendly resume builder | IMPLEMENTED_UNVERIFIED | New | workspace_records.js; semantic single-column templates and PDF print |
| EXTRA-025 | Resume version manager | IMPLEMENTED_UNVERIFIED | New | workspace_records.py, workspace_records.js; previous versions and restoration |
| EXTRA-026 | Referral tracker | IMPLEMENTED_UNVERIFIED | New | workspace_records.py, workspace_records.js |
| EXTRA-027 | Interview preparation workspace | IMPLEMENTED_UNVERIFIED | New | workspace_records.py, workspace_records.js |
| EXTRA-028 | Coding practice tracker | IMPLEMENTED_UNVERIFIED | New | workspace_records.py, workspace_records.js; manual platform tracking |
| EXTRA-029 | Meeting workspace | IMPLEMENTED_UNVERIFIED | New | workspace_records.py, workspace_records.js |
| EXTRA-030 | Daily standup generator | IMPLEMENTED_UNVERIFIED | New | professional_services.py; actual project task state and dependencies |
| EXTRA-031 | Timesheet management | IMPLEMENTED_UNVERIFIED | New | existing time and project services, workspace_professional.js |
| EXTRA-032 | Work journal | IMPLEMENTED_UNVERIFIED | New | workspace_records.py, workspace_records.js |
| EXTRA-033 | Team knowledge base | IMPLEMENTED_UNVERIFIED | New | workspace_records.py, collaboration TLS viewer and scoped sharing |
| EXTRA-034 | Professional report builder | IMPLEMENTED_UNVERIFIED | New | professional_services.py, workspace_professional.js; templated periods and export |
| UTIL-001 | read-only disk inventory, history and duplicate report | IMPLEMENTED_UNVERIFIED | New | disk_inventory.py, background_jobs.py, disk_workspace.js |
| UTIL-002 | read-only local system metrics and process inventory | IMPLEMENTED_UNVERIFIED | New | system_monitor.py, system_workspace.js |
| UTIL-003 | multiline calculation documents, variables and offline units | IMPLEMENTED_UNVERIFIED | New | calculation_parser.js, calculation_workspace.js, utilities.js |
| UTIL-004 | user-initiated delayed screenshots | IMPLEMENTED_UNVERIFIED | Improved | capture_workspace.js; countdown before native capture or after browser source selection |
| UTIL-005 | undoable rotate, flip and resize plus multi-format image export | IMPLEMENTED_UNVERIFIED | Improved | capture_editor.js, capture_workspace.js |
| UTIL-006 | on-demand local text clipboard shelf | IMPLEMENTED_UNVERIFIED | New | clipboard_shelf.js; explicit save, retention, search, collection labels and pinning |
