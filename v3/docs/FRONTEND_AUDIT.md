# Frontend integration inventory

Cross-reference covers **1811 checklist rows including mapped overlaps**, **137 static tools**, and **14 categories**. The registry also imports the live toolbox catalogue at runtime.

All 515 commercial rows have a destination in the registry.

A registered destination indicates where to inspect the workflow. Individual controls, persistence, permissions and platform behavior still need review where the table says review is open. Checklist verification statuses are carried through separately.

| Source classification | Count |
| --- | ---: |
| Dedicated frontend control inspected | 10 |
| Externally blocked | 12 |
| Individual source review open | 390 |
| Internal infrastructure | 61 |
| Internal platform interface | 12 |
| Native workflow, individual review open | 16 |
| Partially implemented | 1 |
| Registered workflow, individual review open | 1309 |

## Requirement cross-reference

| ID | Capability | Checklist status | Frontend finding | Registered destination or source evidence |
| --- | --- | --- | --- | --- |
| ARCH-001 | lightweight entry point | VERIFIED | Internal infrastructure | Test report / benchmark report |
| ARCH-002 | frontend source extraction | VERIFIED | Internal infrastructure | Test report / benchmark report |
| ARCH-003 | native source extraction | VERIFIED | Internal infrastructure | Test report / benchmark report |
| ARCH-004 | storage adapter extraction | VERIFIED | Internal infrastructure | Test report / benchmark report |
| ARCH-005 | HTTP controller modularity | IMPLEMENTED_UNVERIFIED | Internal infrastructure | owner_api.py, application_lifecycle.py, background_jobs.py, runtime.py; owner route context and injectable services |
| ARCH-006 | dependency inversion | IMPLEMENTED_UNVERIFIED | Internal infrastructure | owner_api.py, application_lifecycle.py, background_jobs.py, runtime.py; owner route context and injectable services |
| ARCH-007 | dependency injection | IMPLEMENTED_UNVERIFIED | Internal infrastructure | owner_api.py, application_lifecycle.py, background_jobs.py, runtime.py; owner route context and injectable services |
| ARCH-008 | domain entities | IMPLEMENTED_UNVERIFIED | Internal infrastructure | note_repository.py and CanvasChange in canvas_model.js |
| ARCH-009 | event bus | IMPLEMENTED_UNVERIFIED | Internal infrastructure | JobEvents subscription contract in background_jobs.py |
| ARCH-010 | repository contracts | IMPLEMENTED_UNVERIFIED | Internal infrastructure | note_repository.py and CanvasChange in canvas_model.js |
| ARCH-011 | undo commands | IMPLEMENTED_UNVERIFIED | Internal infrastructure | note_repository.py and CanvasChange in canvas_model.js |
| ARCH-012 | state modeling | IMPLEMENTED_UNVERIFIED | Internal infrastructure | owner_api.py, application_lifecycle.py, background_jobs.py, runtime.py; owner route context and injectable services |
| ARCH-013 | graceful shutdown | IMPLEMENTED_UNVERIFIED | Internal infrastructure | owner_api.py, application_lifecycle.py, background_jobs.py, runtime.py; owner route context and injectable services |
| AUDIT-001 | source inventory | VERIFIED | Internal infrastructure | Test report / benchmark report |
| AUDIT-002 | recoverable original checkpoint | VERIFIED | Internal infrastructure | Test report / benchmark report |
| AUDIT-003 | baseline process benchmark | VERIFIED | Internal infrastructure | Test report / benchmark report |
| AUDIT-004 | baseline note benchmark | VERIFIED | Internal infrastructure | Test report / benchmark report |
| AUDIT-005 | baseline tree benchmark | VERIFIED | Internal infrastructure | Test report / benchmark report |
| AUDIT-006 | live loopback benchmark | BLOCKED | Externally blocked | Loopback listen returns EPERM in this environment |
| NOTES-001 | Markdown editor | VERIFIED | Registered workflow, individual review open | Note library (`view:notes`), New note (`call:newNote`), Markdown source (`note:bSource`) |
| NOTES-002 | live preview | VERIFIED | Registered workflow, individual review open | Note library (`view:notes`), Markdown source (`note:bSource`) |
| NOTES-003 | rich-text editing | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note library (`view:notes`), Markdown source (`note:bSource`) |
| NOTES-004 | source-preview split | VERIFIED | Registered workflow, individual review open | Note library (`view:notes`), Markdown source (`note:bSource`) |
| NOTES-005 | tabs | VERIFIED | Registered workflow, individual review open | Note library (`view:notes`) |
| NOTES-006 | split editing | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note library (`view:notes`), Split notes (`call:openSplitNotes`) |
| NOTES-007 | nested folders | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note library (`view:notes`), New folder (`click:fFolder`) |
| NOTES-008 | multiple workspaces | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note library (`view:notes`), Vaults (`click:fVaults`) |
| NOTES-009 | multiple vaults | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note library (`view:notes`), Vaults (`click:fVaults`) |
| NOTES-010 | wikilinks | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note library (`view:notes`) |
| NOTES-011 | backlinks | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note library (`view:notes`) |
| NOTES-012 | outgoing-links panel | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note library (`view:notes`) |
| NOTES-013 | unlinked mentions | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note library (`view:notes`) |
| NOTES-014 | rename link updates | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note library (`view:notes`) |
| NOTES-015 | global graph | VERIFIED | Dedicated frontend control inspected | Whole graph draws filtered notes and links across pages. The accessible list stays paginated. |
| NOTES-016 | local graph | VERIFIED | Registered workflow, individual review open | Knowledge graph (`click:fGraph`) |
| NOTES-017 | graph navigation | VERIFIED | Registered workflow, individual review open | Knowledge graph (`click:fGraph`) |
| NOTES-018 | graph folder filter | VERIFIED | Registered workflow, individual review open | Knowledge graph (`click:fGraph`) |
| NOTES-019 | graph tag filter | VERIFIED | Registered workflow, individual review open | Knowledge graph (`click:fGraph`), Local note graph (`note:bGraph`) |
| NOTES-020 | graph property filter | VERIFIED | Registered workflow, individual review open | Knowledge graph (`click:fGraph`) |
| NOTES-021 | YAML frontmatter | IMPLEMENTED_UNVERIFIED | Individual source review open | note_link_updates.py, markdown_metadata.py, storage.py, source_editor.js; unambiguous reference rewriting and optional PyYAML |
| NOTES-022 | custom properties | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| NOTES-023 | nested tags | IMPLEMENTED_UNVERIFIED | Individual source review open | Notes runtime and feature modules; focused fixture checks only |
| NOTES-024 | daily notes | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| NOTES-025 | weekly notes | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Daily note (`click:fToday`) |
| NOTES-026 | monthly notes | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Weekly note (`period:week`) |
| NOTES-027 | templates | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Monthly note (`period:month`) |
| NOTES-028 | bookmarks | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| NOTES-029 | favorites | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| NOTES-030 | recents | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| NOTES-031 | note aliases | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Edit note aliases (`note-action:aliases`) |
| NOTES-032 | heading navigation | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| NOTES-033 | table of contents | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| NOTES-034 | callouts | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| NOTES-035 | footnotes | VERIFIED | Individual source review open | Chromium fixture follows embedded heading, checks footnote and tabs, and advances Markdown slides |
| NOTES-036 | citations | IMPLEMENTED_UNVERIFIED | Individual source review open | markdown.js; citation references and collapsible callouts |
| NOTES-037 | collapsibles | IMPLEMENTED_UNVERIFIED | Individual source review open | markdown.js; citation references and collapsible callouts |
| NOTES-038 | block-level references | IMPLEMENTED_UNVERIFIED | Individual source review open | Notes runtime and feature modules; focused fixture checks only |
| NOTES-039 | heading references | VERIFIED | Individual source review open | Chromium fixture follows embedded heading, checks footnote and tabs, and advances Markdown slides |
| NOTES-040 | transclusion | VERIFIED | Individual source review open | Chromium fixture follows embedded heading, checks footnote and tabs, and advances Markdown slides |
| NOTES-041 | embedded note sections | VERIFIED | Individual source review open | Chromium fixture follows embedded heading, checks footnote and tabs, and advances Markdown slides |
| NOTES-042 | embedded files | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Attach files to a note (`note:bAtt`) |
| NOTES-043 | synced blocks | IMPLEMENTED_UNVERIFIED | Individual source review open | split_notes.js and synced_blocks.py; independent editing and optimistic cross-note updates |
| NOTES-044 | dynamic collections | IMPLEMENTED_UNVERIFIED | Dedicated frontend control inspected | Note collections persist vault-scoped queries and open current FTS results. Chromium exercised creation and reload. |
| NOTES-045 | version history | VERIFIED | Registered workflow, individual review open | Note history (`note:bHist`) |
| NOTES-046 | comparisons | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note history (`note:bHist`) |
| NOTES-047 | visual diffs | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note history (`note:bHist`) |
| NOTES-048 | side-by-side diffs | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note history (`note:bHist`) |
| NOTES-049 | revision restoration | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note history (`note:bHist`) |
| NOTES-050 | distraction-free mode | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note focus mode (`note-plugin:Focus mode`) |
| NOTES-051 | focus mode | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Note focus mode (`note-plugin:Focus mode`) |
| NOTES-052 | presentation | VERIFIED | Registered workflow, individual review open | Present note (`note:bPresent`) |
| NOTES-053 | Markdown slides | VERIFIED | Registered workflow, individual review open | Present note (`note:bPresent`) |
| NOTES-054 | document export | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Copy or export note (`note-plugin:Copy or export this note`) |
| NOTES-055 | Obsidian import | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vaults (`click:fVaults`) |
| NOTES-056 | Obsidian export | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vaults (`click:fVaults`) |
| CANVAS-001 | infinite workspace | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-002 | pan | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-003 | zoom | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-004 | minimap | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-005 | grid | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-006 | snapping | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-007 | text cards | VERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-008 | note cards | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-009 | image cards | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-010 | PDF cards | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-011 | file cards | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-012 | document previews | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-013 | shapes | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-014 | connectors | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-015 | arrows | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-016 | flowcharts | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-017 | mind maps | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-018 | freehand | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-019 | handwriting | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-020 | pen | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-021 | eraser | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-022 | pressure | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-023 | grouping | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-024 | locking | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-025 | layers | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-026 | alignment | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-027 | distribution | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-028 | multiple selection | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-029 | drag and drop | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-030 | resize | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-031 | rotate | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-032 | clipboard | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-033 | undo | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-034 | redo | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-035 | shortcuts | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-036 | search | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-037 | SVG export | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-038 | PNG export | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-039 | PDF export | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-040 | JSON Canvas import | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-041 | JSON Canvas export | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-042 | persistence | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| CANVAS-043 | viewport culling | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Canvas and whiteboards (`click:fCanvas`) |
| DIAGRAM-001 | Mermaid | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-002 | PlantUML | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-003 | flowcharts | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-004 | sequence | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-005 | class | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-006 | state | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-007 | ER | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-008 | architecture | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-009 | Gantt | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-010 | mind maps | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-011 | inline LaTeX | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-012 | block LaTeX | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-013 | preview | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-014 | source editor | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-015 | validation | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-016 | error reporting | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-017 | SVG export | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-018 | PNG export | VERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-019 | note embedding | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| DIAGRAM-020 | local sandbox | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Diagrams and equations (`click:fDiagrams`) |
| SHEET-001 | grid | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-002 | worksheet browsing | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-003 | worksheet authoring | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-004 | editable cells | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-005 | formatting | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-006 | cell references | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-007 | relative references | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-008 | absolute references | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-009 | cross-sheet references | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-010 | formula autocomplete | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-011 | formula validation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-012 | dependency tracking | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-013 | recalculation | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-014 | cycle detection | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-015 | sorting | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-016 | filtering | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-017 | conditional formatting | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-018 | data validation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-019 | freeze rows | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-020 | freeze columns | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-021 | merge cells | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-022 | CSV import | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-023 | CSV export | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-024 | XLSX import | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-025 | XLSX export | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-026 | pivots | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-027 | interactive charts | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-028 | bar charts | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-029 | line charts | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-030 | pie charts | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-031 | scatter plots | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-032 | area charts | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| SHEET-033 | note charts | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-001 | SUM | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-002 | AVERAGE | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-003 | COUNT | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-004 | COUNTIF | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-005 | SUMIF | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-006 | IF | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-007 | AND | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-008 | OR | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-009 | MIN | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-010 | MAX | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-011 | ROUND | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-012 | INDEX | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-013 | MATCH | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-014 | VLOOKUP | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-015 | XLOOKUP | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-016 | FILTER | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-017 | SORT | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-018 | date functions | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| FORMULA-019 | safe spreadsheet parser | VERIFIED | Registered workflow, individual review open | Spreadsheets and charts (`click:fWorkbooks`) |
| RECORD-001 | templates | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault databases (`call:allRecords`) |
| RECORD-002 | nested databases | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault databases (`call:allRecords`) |
| RECORD-003 | relations | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault databases (`call:allRecords`) |
| RECORD-004 | rollups | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault databases (`call:allRecords`) |
| RECORD-005 | formula properties | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault databases (`call:allRecords`) |
| RECORD-006 | table | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault databases (`call:allRecords`) |
| RECORD-007 | Kanban | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault databases (`call:allRecords`) |
| RECORD-008 | calendar | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault databases (`call:allRecords`) |
| RECORD-009 | timeline | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault databases (`call:allRecords`) |
| RECORD-010 | gallery | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault databases (`call:allRecords`) |
| RECORD-011 | grouping | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault databases (`call:allRecords`) |
| RECORD-012 | saved filters | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault databases (`call:allRecords`) |
| RECORD-013 | embedded views | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault databases (`call:allRecords`) |
| IDE-001 | highlighting | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-002 | language modes | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-003 | autocomplete | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-004 | multi-cursor | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-005 | multiple selections | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-006 | folding | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-007 | bracket matching | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-008 | indentation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-009 | find and replace | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-010 | regex search | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-011 | workspace search | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-012 | snippets | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-013 | formatting | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-014 | linting | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-015 | diagnostics | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-016 | error indicators | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-017 | minimap | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-018 | split editors | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-019 | tabs | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-020 | explorer | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-021 | symbol outline | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-022 | command palette | VERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-023 | configurable shortcuts | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-024 | terminal | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Terminal (`ide:terminal`) |
| IDE-025 | terminal sessions | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-026 | environment variables | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`) |
| IDE-027 | virtual environments | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-028 | interpreter selection | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-029 | project settings | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-030 | dependencies | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-031 | package managers | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-032 | build tasks | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`), Run a code snippet (`call:codeRunner`) |
| IDE-033 | run commands | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`), Run a code snippet (`call:codeRunner`) |
| IDE-034 | test explorer | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-035 | test discovery | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-036 | individual tests | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-037 | suite execution | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-038 | test navigation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-039 | coverage | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-040 | CPU profiling | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-041 | memory profiling | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-042 | dependency graph | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-043 | dev server | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-044 | hot reload | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-045 | port management | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| IDE-046 | process management | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code editor (`call:openIde`), Development tools (`ide:development`) |
| LSP-001 | initialize | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-002 | capabilities | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-003 | document sync | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-004 | completion | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-005 | hover | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-006 | signature help | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-007 | definition | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-008 | declaration | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-009 | implementation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-010 | references | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-011 | document symbols | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-012 | workspace symbols | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-013 | rename | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-014 | actions | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-015 | diagnostics | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-016 | formatting | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-017 | semantic tokens | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-018 | lifecycle | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-019 | restart | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-020 | Python | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-021 | JavaScript | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-022 | TypeScript | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-023 | HTML | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-024 | CSS | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-025 | JSON | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-026 | YAML | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-027 | C | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-028 | C++ | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-029 | Rust | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-030 | Go | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-031 | Java | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-032 | SQL | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-033 | Bash | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-034 | Markdown | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-035 | detection | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| LSP-036 | installation instructions | VERIFIED | Registered workflow, individual review open | Language servers (`ide:language`) |
| DAP-001 | breakpoints | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-002 | conditional breakpoints | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-003 | logpoints | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-004 | start | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-005 | stop | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-006 | pause | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-007 | continue | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-008 | step into | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-009 | step over | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-010 | step out | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-011 | variables | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-012 | watches | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-013 | stack | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-014 | console | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-015 | threads | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-016 | launch profiles | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| DAP-017 | attach | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Debugger (`ide:debugger`) |
| GIT-001 | init | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-002 | clone | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-003 | discovery | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-004 | status | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-005 | stage | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-006 | unstage | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-007 | partial staging | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-008 | commits | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-009 | history | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-010 | commit graph | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-011 | create branch | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-012 | switch branch | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-013 | compare branches | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-014 | merge | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-015 | rebase | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-016 | cherry-pick | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-017 | stash | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-018 | blame | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-019 | file history | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-020 | commit visualization | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-021 | side-by-side diff | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-022 | conflict editor | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-023 | remotes | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-024 | fetch | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-025 | pull | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-026 | push | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-027 | tags | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`) |
| GIT-028 | GitHub authentication | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | GitHub (`ide:github`) |
| GIT-029 | pull requests | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | GitHub (`ide:github`) |
| GIT-030 | create pull request | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | GitHub (`ide:github`) |
| GIT-031 | reviews | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | GitHub (`ide:github`) |
| GIT-032 | PR comments | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | GitHub (`ide:github`) |
| GIT-033 | issues | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | GitHub (`ide:github`) |
| GIT-034 | destructive confirmation | VERIFIED | Registered workflow, individual review open | Git source control (`ide:git`), GitHub (`ide:github`) |
| GIT-035 | secure credentials | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | GitHub (`ide:github`) |
| DOCKER-001 | discovery | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Docker (`lazy:docker`) |
| DOCKER-002 | create | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Docker (`lazy:docker`) |
| DOCKER-003 | start | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Docker (`lazy:docker`) |
| DOCKER-004 | stop | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Docker (`lazy:docker`) |
| DOCKER-005 | restart | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Docker (`lazy:docker`) |
| DOCKER-006 | logs | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Docker (`lazy:docker`) |
| DOCKER-007 | terminal | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Docker (`lazy:docker`) |
| DOCKER-008 | images | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Docker (`lazy:docker`) |
| DOCKER-009 | volumes | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Docker (`lazy:docker`) |
| DOCKER-010 | networks | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Docker (`lazy:docker`) |
| DOCKER-011 | Compose | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Docker (`lazy:docker`) |
| DOCKER-012 | monitoring | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Docker (`lazy:docker`) |
| DOCKER-013 | ports | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Docker (`lazy:docker`) |
| SSH-001 | connections | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SSH development (`lazy:ssh`) |
| SSH-002 | key authentication | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SSH development (`lazy:ssh`) |
| SSH-003 | remote browsing | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SSH development (`lazy:ssh`) |
| SSH-004 | remote editing | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SSH development (`lazy:ssh`) |
| SSH-005 | remote terminal | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SSH development (`lazy:ssh`) |
| SSH-006 | remote commands | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SSH development (`lazy:ssh`) |
| SSH-007 | sessions | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SSH development (`lazy:ssh`) |
| SSH-008 | profiles | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SSH development (`lazy:ssh`) |
| SSH-009 | recovery | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SSH development (`lazy:ssh`) |
| SSH-010 | host key validation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SSH development (`lazy:ssh`) |
| SQL-001 | SQLite | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-002 | PostgreSQL | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Network databases (`lazy:databases`) |
| SQL-003 | MySQL | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Network databases (`lazy:databases`) |
| SQL-004 | profiles | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Network databases (`lazy:databases`) |
| SQL-005 | secure credentials | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Network databases (`lazy:databases`) |
| SQL-006 | database browser | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-007 | schemas | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-008 | tables | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-009 | columns | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-010 | indexes | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-011 | foreign keys | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-012 | editor | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-013 | autocomplete | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-014 | query execution | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-015 | history | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-016 | saved queries | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-017 | cancellation | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-018 | pagination | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-019 | record editing | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-020 | transactions | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-021 | plans | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-022 | CSV export | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-023 | JSON export | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-024 | import | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-025 | database export | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-026 | read-only | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-027 | ER diagrams | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-028 | multiple connections | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| SQL-029 | destructive confirmation | VERIFIED | Registered workflow, individual review open | SQLite Explorer (`click:fSqlite`) |
| HTTP-001 | GET | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-002 | POST | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-003 | PUT | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-004 | PATCH | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-005 | DELETE | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-006 | HEAD | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-007 | OPTIONS | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-008 | headers | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-009 | query parameters | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-010 | JSON | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-011 | forms | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-012 | multipart | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-013 | binary | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-014 | basic auth | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-015 | bearer auth | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-016 | API keys | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-017 | OAuth | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-018 | collections | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-019 | folders | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-020 | environments | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-021 | secrets | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-022 | history | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-023 | formatting | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-024 | response headers | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-025 | timing | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-026 | size | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-027 | cookies | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-028 | cancel | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-029 | timeouts | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-030 | TLS validation | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-031 | WebSockets | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | WebSocket testing (`lazy:api-websocket`) |
| HTTP-032 | WebSocket history | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | WebSocket testing (`lazy:api-websocket`) |
| HTTP-033 | GraphQL queries | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-034 | GraphQL mutations | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-035 | subscriptions | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`), WebSocket testing (`lazy:api-websocket`) |
| HTTP-036 | schema | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-037 | OpenAPI | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-038 | Postman import | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-039 | Postman export | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-040 | cURL import | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-041 | cURL export | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-042 | collection runner | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| HTTP-043 | assertions | VERIFIED | Registered workflow, individual review open | HTTP and API testing (`lazy:api`) |
| NOTEBOOK-001 | IPYNB | VERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-002 | Markdown cells | VERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-003 | code cells | VERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-004 | run cell | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-005 | run all | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-006 | run selection | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-007 | kernel discovery | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-008 | kernel selection | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-009 | restart | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-010 | interrupt | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-011 | counters | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-012 | stdout | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-013 | stderr | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-014 | rich outputs | VERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-015 | images | VERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-016 | tables | VERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-017 | charts | VERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-018 | variables | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-019 | export | VERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-020 | autosave | VERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-021 | checkpoints | VERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| NOTEBOOK-022 | trust prompt | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Notebooks (`lazy:notebooks`) |
| PROJECT-001 | multiple projects | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-002 | dashboards | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-003 | tasks | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project tasks (`project:list`) |
| PROJECT-004 | subtasks | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project tasks (`project:list`) |
| PROJECT-005 | priority | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project tasks (`project:list`) |
| PROJECT-006 | status | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project tasks (`project:list`) |
| PROJECT-007 | assignment | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project tasks (`project:list`) |
| PROJECT-008 | labels | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project tasks (`project:list`) |
| PROJECT-009 | milestones | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project tasks (`project:list`) |
| PROJECT-010 | due dates | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project tasks (`project:list`) |
| PROJECT-011 | start dates | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project tasks (`project:list`) |
| PROJECT-012 | recurrence | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project tasks (`project:list`) |
| PROJECT-013 | dependencies | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project tasks (`project:list`), Task dependencies (`project:dependencies`) |
| PROJECT-014 | dependency visualization | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Task dependencies (`project:dependencies`) |
| PROJECT-015 | critical path | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Task dependencies (`project:dependencies`) |
| PROJECT-016 | Kanban | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Kanban board (`project:board`) |
| PROJECT-017 | Gantt | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project timeline (`project:timeline`) |
| PROJECT-018 | timeline | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project timeline (`project:timeline`) |
| PROJECT-019 | calendar | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`), Project calendar (`project:calendar`) |
| PROJECT-020 | sprints | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-021 | backlogs | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-022 | sprint planning | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-023 | sprint goals | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-024 | points | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-025 | burndown | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-026 | velocity | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-027 | progress | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-028 | templates | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-029 | comments | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-030 | attachments | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-031 | activity | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-032 | reminders | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-033 | overdue | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-034 | import | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PROJECT-035 | export | VERIFIED | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| PRODUCT-001 | time tracking | VERIFIED | Registered workflow, individual review open | Time tracking (`productivity:time`) |
| PRODUCT-002 | project time | VERIFIED | Registered workflow, individual review open | Time tracking (`productivity:time`) |
| PRODUCT-003 | task time | VERIFIED | Registered workflow, individual review open | Time tracking (`productivity:time`) |
| PRODUCT-004 | manual entries | VERIFIED | Registered workflow, individual review open | Time tracking (`productivity:time`) |
| PRODUCT-005 | pause | VERIFIED | Registered workflow, individual review open | Time tracking (`productivity:time`) |
| PRODUCT-006 | resume | VERIFIED | Registered workflow, individual review open | Time tracking (`productivity:time`) |
| PRODUCT-007 | Pomodoro | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Time tracking (`productivity:time`) |
| PRODUCT-008 | focus durations | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Time tracking (`productivity:time`) |
| PRODUCT-009 | break durations | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Time tracking (`productivity:time`) |
| PRODUCT-010 | habit tracker | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Habits (`productivity:habits`) |
| PRODUCT-011 | habit streaks | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Habits (`productivity:habits`) |
| PRODUCT-012 | habit calendars | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Habits (`productivity:habits`) |
| PRODUCT-013 | goals | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Goals (`productivity:goals`) |
| PRODUCT-014 | milestones | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Goals (`productivity:goals`) |
| PRODUCT-015 | daily planner | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Planner (`productivity:planner`) |
| PRODUCT-016 | weekly planner | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Planner (`productivity:planner`) |
| PRODUCT-017 | monthly planner | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Planner (`productivity:planner`) |
| PRODUCT-018 | reminders | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Reminders (`productivity:reminders`) |
| PRODUCT-019 | recurring reminders | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Reminders (`productivity:reminders`) |
| PRODUCT-020 | dashboards | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Productivity overview (`productivity:dashboard`) |
| PRODUCT-021 | widgets | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Productivity overview (`productivity:dashboard`) |
| PRODUCT-022 | daily reports | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Productivity overview (`productivity:dashboard`) |
| PRODUCT-023 | weekly reports | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Productivity overview (`productivity:dashboard`) |
| PRODUCT-024 | monthly reports | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Productivity overview (`productivity:dashboard`) |
| PRODUCT-025 | export | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Productivity overview (`productivity:dashboard`) |
| PRODUCT-026 | timezone correctness | VERIFIED | Individual source review open | Persisted project and task time, report overlap using different UTC offsets |
| FINANCE-001 | dashboard | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`) |
| FINANCE-002 | income | VERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`), Transactions (`finance:transactions`) |
| FINANCE-003 | expenses | VERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`), Transactions (`finance:transactions`) |
| FINANCE-004 | categories | VERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`), Accounts and categories (`finance:accounts`) |
| FINANCE-005 | accounts | VERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`), Accounts and categories (`finance:accounts`) |
| FINANCE-006 | balances | VERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`), Accounts and categories (`finance:accounts`) |
| FINANCE-007 | transfers | VERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`), Accounts and categories (`finance:accounts`) |
| FINANCE-008 | monthly budgets | VERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`) |
| FINANCE-009 | budget categories | VERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`) |
| FINANCE-010 | recurrence | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`), Recurring transactions (`finance:recurring`) |
| FINANCE-011 | savings | VERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`) |
| FINANCE-012 | search | VERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`) |
| FINANCE-013 | filters | VERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`) |
| FINANCE-014 | charts | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`) |
| FINANCE-015 | cash flow | VERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`) |
| FINANCE-016 | daily reports | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`) |
| FINANCE-017 | weekly reports | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`) |
| FINANCE-018 | monthly reports | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Finance dashboard (`finance:overview`) |
| FINANCE-019 | CSV import | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Transactions (`finance:transactions`) |
| FINANCE-020 | CSV export | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Transactions (`finance:transactions`) |
| FINANCE-021 | receipt attachments | VERIFIED | Registered workflow, individual review open | Transactions (`finance:transactions`) |
| FINANCE-022 | invoice generator | VERIFIED | Registered workflow, individual review open | Invoices (`finance:invoices`) |
| FINANCE-023 | invoice templates | VERIFIED | Registered workflow, individual review open | Invoices (`finance:invoices`) |
| FINANCE-024 | customers | VERIFIED | Registered workflow, individual review open | Invoices (`finance:invoices`) |
| FINANCE-025 | items | VERIFIED | Registered workflow, individual review open | Invoices (`finance:invoices`) |
| FINANCE-026 | discounts | VERIFIED | Registered workflow, individual review open | Invoices (`finance:invoices`) |
| FINANCE-027 | taxes | VERIFIED | Registered workflow, individual review open | Invoices (`finance:invoices`) |
| FINANCE-028 | numbering | VERIFIED | Registered workflow, individual review open | Invoices (`finance:invoices`) |
| FINANCE-029 | payments | VERIFIED | Registered workflow, individual review open | Invoices (`finance:invoices`) |
| FINANCE-030 | outstanding balances | VERIFIED | Registered workflow, individual review open | Invoices (`finance:invoices`) |
| FINANCE-031 | PDF invoices | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Invoices (`finance:invoices`) |
| FINANCE-032 | decimal totals | VERIFIED | Registered workflow, individual review open | Invoices (`finance:invoices`) |
| CRM-001 | clients | VERIFIED | Registered workflow, individual review open | Clients (`crm:clients`) |
| CRM-002 | contacts | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`), CRM contacts (`crm:contacts`) |
| CRM-003 | companies | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`), Companies (`crm:companies`) |
| CRM-004 | pipeline | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`), Deal pipeline (`crm:pipeline`) |
| CRM-005 | leads | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`), Deal pipeline (`crm:pipeline`) |
| CRM-006 | deals | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`), Deal pipeline (`crm:pipeline`) |
| CRM-007 | stages | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`), Deal pipeline (`crm:pipeline`) |
| CRM-008 | notes | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`), Deal pipeline (`crm:pipeline`) |
| CRM-009 | communications | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`), Deal pipeline (`crm:pipeline`) |
| CRM-010 | follow-ups | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`) |
| CRM-011 | tasks | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`) |
| CRM-012 | documents | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`) |
| CRM-013 | projects | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`) |
| CRM-014 | invoices | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`) |
| CRM-015 | revenue | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`) |
| CRM-016 | dashboards | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`), CRM reports (`crm:reports`) |
| CRM-017 | reports | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`), CRM reports (`crm:reports`) |
| CRM-018 | import | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`) |
| CRM-019 | export | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`) |
| CRM-020 | search | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`) |
| CRM-021 | editing | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clients (`crm:clients`) |
| CAPTURE-001 | screen recording | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-002 | window recording | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-003 | region recording | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-004 | microphone audio | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-005 | system audio | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-006 | pause | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-007 | resume | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-008 | duration | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-009 | recording export | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-010 | fullscreen screenshots | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-011 | window screenshots | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-012 | region screenshots | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-013 | crop | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-014 | arrows | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-015 | rectangles | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-016 | circles | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-017 | text | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-018 | highlight | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-019 | blur | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-020 | pixelate | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-021 | redact | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-022 | undo | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-023 | redo | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-024 | clipboard | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-025 | save | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-026 | attachments | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| CAPTURE-027 | capture consent | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| MAC-001 | quick notes | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | Quick capture (`click:fQuick`) |
| MAC-002 | global shortcuts | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | Keyboard shortcuts (`settings:Shortcuts`) |
| MAC-003 | menu bar | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | Existing macOS-specific source inspected |
| MAC-004 | notifications | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | Existing macOS-specific source inspected |
| MAC-005 | Keychain | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | credentials.py, runtime.py, plugins.js |
| MAC-006 | Touch ID | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | native/main.swift, native/system.swift, native/Info.plist.template, workspace_preferences.js; Touch ID hardware and registered app bundle required |
| MAC-007 | Share Sheet | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | native/main.swift, native/system.swift, native/Info.plist.template, workspace_preferences.js; Touch ID hardware and registered app bundle required |
| MAC-008 | share extensions | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | Share app extension and Inbox integration require a signed app group |
| MAC-009 | URL schemes | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | native/main.swift, native/system.swift, native/Info.plist.template, workspace_preferences.js; Touch ID hardware and registered app bundle required |
| MAC-010 | Universal Links | BLOCKED | Externally blocked | App-side handler and signing entitlements implemented; requires provisioned domain and hosted AASA |
| MAC-011 | file dialogs | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | Existing macOS-specific source inspected |
| MAC-012 | Finder | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | Existing macOS-specific source inspected |
| MAC-013 | drag and drop | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | Existing macOS-specific source inspected |
| MAC-014 | menus | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | Existing macOS-specific source inspected |
| MAC-015 | Dock | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | Existing macOS-specific source inspected |
| MAC-016 | windows | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | Existing macOS-specific source inspected |
| MAC-017 | permission handling | IMPLEMENTED_UNVERIFIED | Native workflow, individual review open | Existing macOS-specific source inspected |
| SYNC-001 | provider architecture | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-002 | filesystem | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-003 | iCloud | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-004 | WebDAV | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-005 | peer-to-peer | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-006 | Git provider | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-007 | manual | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-008 | automatic | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-009 | incremental | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-010 | watching | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-011 | change tracking | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-012 | attachments | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-013 | conflict detection | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-014 | conflict resolution | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-015 | offline | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-016 | resume | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-017 | retry | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-018 | history | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-019 | status | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-020 | selective sync | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-021 | integrity | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-022 | versions | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-023 | deletions | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-024 | devices | VERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-025 | encryption | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| SYNC-026 | authenticated transport | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Vault synchronization (`click:fSync`) |
| COLLAB-001 | shared workspace | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-002 | notes | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-003 | CRDT editing | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-004 | cursors | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-005 | presence | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-006 | identity | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-007 | invitations | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-008 | permissions | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-009 | owner | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-010 | admin | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-011 | editor | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-012 | commenter | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-013 | viewer | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-014 | comments | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-015 | approval | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-016 | reviews | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-017 | approval history | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-018 | audit log | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-019 | offline edits | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-020 | offline conflict resolution | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-021 | reconnect | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-022 | reconciliation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-023 | persistent CRDT | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| COLLAB-024 | backend authorization | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`), Sharing preferences (`settings:Sharing & clipper`) |
| COLLAB-025 | Markdown serialization | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`), Sharing preferences (`settings:Sharing & clipper`) |
| COLLAB-026 | owner-tool isolation | VERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`), Sharing preferences (`settings:Sharing & clipper`) |
| COLLAB-027 | ordering tests | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Shared workspaces (`click:fCollaborate`) |
| PLATFORM-001 | filesystem interface | IMPLEMENTED_UNVERIFIED | Internal platform interface | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-002 | credential interface | IMPLEMENTED_UNVERIFIED | Internal platform interface | CredentialStore protocol and macOS adapter in credentials.py |
| PLATFORM-003 | notifications interface | IMPLEMENTED_UNVERIFIED | Internal platform interface | desktop_platform.py and vault_watcher.py; platform-aware notifications, process API, watcher fallback, and folder selection |
| PLATFORM-004 | clipboard interface | IMPLEMENTED_UNVERIFIED | Internal platform interface | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-005 | shortcut interface | IMPLEMENTED_UNVERIFIED | Internal platform interface | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-006 | window interface | IMPLEMENTED_UNVERIFIED | Internal platform interface | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-007 | capture interface | IMPLEMENTED_UNVERIFIED | Internal platform interface | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-008 | update interface | IMPLEMENTED_UNVERIFIED | Internal platform interface | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-009 | process interface | IMPLEMENTED_UNVERIFIED | Internal platform interface | desktop_platform.py and vault_watcher.py; platform-aware notifications, process API, watcher fallback, and folder selection |
| PLATFORM-010 | watcher interface | IMPLEMENTED_UNVERIFIED | Internal platform interface | desktop_platform.py and vault_watcher.py; platform-aware notifications, process API, watcher fallback, and folder selection |
| PLATFORM-011 | auth interface | IMPLEMENTED_UNVERIFIED | Internal platform interface | note_repository.py, workspace_platform.js and mac_capture.py |
| PLATFORM-012 | file dialog interface | IMPLEMENTED_UNVERIFIED | Internal platform interface | desktop_platform.py and vault_watcher.py; platform-aware notifications, process API, watcher fallback, and folder selection |
| PLATFORM-013 | Windows verification | BLOCKED | Externally blocked | Portable archive built on macOS; target Windows runner needed |
| PLATFORM-014 | Linux verification | BLOCKED | Externally blocked | Portable archive built on macOS; target Linux runner needed |
| PLATFORM-015 | mobile browsing | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Mobile workspace setup (`call:mobileSetup`) |
| PLATFORM-016 | mobile editing | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Mobile workspace setup (`call:mobileSetup`) |
| PLATFORM-017 | mobile preview | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Mobile workspace setup (`call:mobileSetup`) |
| PLATFORM-018 | mobile search | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Mobile workspace setup (`call:mobileSetup`) |
| PLATFORM-019 | mobile tasks | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Mobile workspace setup (`call:mobileSetup`) |
| PLATFORM-020 | mobile quick notes | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Mobile workspace setup (`call:mobileSetup`) |
| PLATFORM-021 | mobile attachments | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Mobile workspace setup (`call:mobileSetup`) |
| PLATFORM-022 | mobile offline | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Mobile workspace setup (`call:mobileSetup`) |
| PLATFORM-023 | mobile sync | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Mobile workspace setup (`call:mobileSetup`) |
| PLATFORM-024 | mobile conflicts | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Mobile workspace setup (`call:mobileSetup`) |
| PLATFORM-025 | mobile auth | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Mobile workspace setup (`call:mobileSetup`) |
| PLATFORM-026 | shared API contracts | IMPLEMENTED_UNVERIFIED | Internal infrastructure | Mobile workspace setup (`call:mobileSetup`) |
| SEARCH-001 | FTS5 | VERIFIED | Internal infrastructure | Find notes (`call:switcher`) |
| SEARCH-002 | content | VERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-003 | filenames | VERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-004 | metadata | VERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-005 | tags | VERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-006 | headings | VERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-007 | attachments | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-008 | prefix | VERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-009 | phrase | VERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-010 | Boolean | VERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-011 | folder filter | VERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-012 | date filter | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-013 | file-type filter | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-014 | highlighting | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-015 | snippets | VERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| SEARCH-016 | ranking | VERIFIED | Internal infrastructure | Find notes (`call:switcher`) |
| SEARCH-017 | incremental refresh | VERIFIED | Internal infrastructure | Find notes (`call:switcher`) |
| SEARCH-018 | rebuild | VERIFIED | Dedicated frontend control inspected | Search index maintenance calls the owner rebuild endpoint. |
| SEARCH-019 | consistency check | VERIFIED | Dedicated frontend control inspected | Search index maintenance calls the owner integrity-check endpoint. |
| SEARCH-020 | background indexing | IMPLEMENTED_UNVERIFIED | Internal infrastructure | Find notes (`call:switcher`) |
| SEARCH-021 | watcher | IMPLEMENTED_UNVERIFIED | Internal infrastructure | Find notes (`call:switcher`) |
| SEARCH-022 | external file changes | VERIFIED | Internal infrastructure | Find notes (`call:switcher`) |
| SEARCH-023 | search UI | VERIFIED | Registered workflow, individual review open | Find notes (`call:switcher`) |
| PERF-001 | scheduler | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Background operations (`call:openBackgroundQueue`) |
| PERF-002 | queues | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Background operations (`call:openBackgroundQueue`) |
| PERF-003 | cancellation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Background operations (`call:openBackgroundQueue`) |
| PERF-004 | progress | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Background operations (`call:openBackgroundQueue`) |
| PERF-005 | priorities | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Background operations (`call:openBackgroundQueue`) |
| PERF-006 | retry | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Background operations (`call:openBackgroundQueue`) |
| PERF-007 | recovery | IMPLEMENTED_UNVERIFIED | Individual source review open | background_jobs.py, workspace_preferences.js, runtime.py; durable queue, cancellation checkpoints and event subscribers |
| PERF-008 | event bus | IMPLEMENTED_UNVERIFIED | Individual source review open | background_jobs.py, workspace_preferences.js, runtime.py; durable queue, cancellation checkpoints and event subscribers |
| PERF-009 | watch debounce | IMPLEMENTED_UNVERIFIED | Individual source review open | vault_watcher.py |
| PERF-010 | lazy modules | IMPLEMENTED_UNVERIFIED | Individual source review open | lazy_workspaces.js, workspace_preferences.js, workspace.css, storage.py; on-demand workspaces, visual virtualization and bounded cache invalidation |
| PERF-011 | lazy assets | IMPLEMENTED_UNVERIFIED | Individual source review open | lazy_workspaces.js, workspace_preferences.js, workspace.css, storage.py; on-demand workspaces, visual virtualization and bounded cache invalidation |
| PERF-012 | virtual lists | IMPLEMENTED_UNVERIFIED | Individual source review open | lazy_workspaces.js, workspace_preferences.js, workspace.css, storage.py; on-demand workspaces, visual virtualization and bounded cache invalidation |
| PERF-013 | virtual sheets | IMPLEMENTED_UNVERIFIED | Individual source review open | sheet_grid.js |
| PERF-014 | virtual notes | IMPLEMENTED_UNVERIFIED | Individual source review open | lazy_workspaces.js, workspace_preferences.js, workspace.css, storage.py; on-demand workspaces, visual virtualization and bounded cache invalidation |
| PERF-015 | pagination | VERIFIED | Individual source review open | Chromium search pages exercised with 35 matches |
| PERF-016 | streaming | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| PERF-017 | bounded caches | IMPLEMENTED_UNVERIFIED | Individual source review open | lazy_workspaces.js, workspace_preferences.js, workspace.css, storage.py; on-demand workspaces, visual virtualization and bounded cache invalidation |
| PERF-018 | invalidation | IMPLEMENTED_UNVERIFIED | Individual source review open | lazy_workspaces.js, workspace_preferences.js, workspace.css, storage.py; on-demand workspaces, visual virtualization and bounded cache invalidation |
| PERF-019 | memory optimization | IMPLEMENTED_UNVERIFIED | Individual source review open | bounded caches, streaming and virtual rendering, shared canvas history and animation-frame coalescing |
| PERF-020 | CPU optimization | IMPLEMENTED_UNVERIFIED | Individual source review open | bounded caches, streaming and virtual rendering, shared canvas history and animation-frame coalescing |
| PERF-021 | startup benchmark | VERIFIED | Individual source review open | Test report / benchmark report |
| PERF-022 | note-open benchmark | VERIFIED | Individual source review open | Test report / benchmark report |
| PERF-023 | query benchmark | VERIFIED | Individual source review open | Test report / benchmark report |
| PERF-024 | index tree benchmark | VERIFIED | Individual source review open | Test report / benchmark report |
| PERF-025 | large note benchmark | VERIFIED | Individual source review open | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-026 | canvas benchmark | VERIFIED | Individual source review open | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-027 | formula benchmark | VERIFIED | Individual source review open | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-028 | memory benchmark | VERIFIED | Individual source review open | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-029 | CPU benchmark | VERIFIED | Individual source review open | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-030 | sync benchmark | VERIFIED | Individual source review open | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-031 | concurrency benchmark | VERIFIED | Individual source review open | Executed three-sample workspace_scale.py workloads; BENCHMARK_REPORT.md |
| PERF-032 | crash recovery | IMPLEMENTED_UNVERIFIED | Individual source review open | workspace_preferences.js, notes.js, local_database.py; bounded browser draft recovery and atomic SQLite migration recovery |
| PERF-033 | autosave | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| PERF-034 | journals | IMPLEMENTED_UNVERIFIED | Individual source review open | workspace_preferences.js, notes.js, local_database.py; bounded browser draft recovery and atomic SQLite migration recovery |
| SEC-001 | loopback binding | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| SEC-002 | session authentication | VERIFIED | Individual source review open | Test report / benchmark report |
| SEC-003 | origin validation | VERIFIED | Individual source review open | Test report / benchmark report |
| SEC-004 | CSRF header | VERIFIED | Individual source review open | Test report / benchmark report |
| SEC-005 | CSP framing and attachment policy | VERIFIED | Individual source review open | Test report / benchmark report |
| SEC-006 | session lifecycle | VERIFIED | Individual source review open | HTTP integration verifies opaque owner cookie issue and revocation; session expiry unit test |
| SEC-007 | validation | IMPLEMENTED_UNVERIFIED | Individual source review open | owner API validation, Markdown renderer, bounded SQL and escaped UI values |
| SEC-008 | escaping | IMPLEMENTED_UNVERIFIED | Individual source review open | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-009 | Markdown sanitization | IMPLEMENTED_UNVERIFIED | Individual source review open | owner API validation, Markdown renderer, bounded SQL and escaped UI values |
| SEC-010 | note path validation | VERIFIED | Individual source review open | Test report / benchmark report |
| SEC-011 | traversal protection | VERIFIED | Individual source review open | Test report / benchmark report |
| SEC-012 | attachment symlink checks | VERIFIED | Individual source review open | Test report / benchmark report |
| SEC-013 | secure uploads | IMPLEMENTED_UNVERIFIED | Individual source review open | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-014 | JSON size limit | VERIFIED | Individual source review open | Test report / benchmark report |
| SEC-015 | archive extraction | IMPLEMENTED_UNVERIFIED | Individual source review open | vault_backup.py, sync_transport.py; validated archive paths and recoverable backup extraction |
| SEC-016 | command boundary | IMPLEMENTED_UNVERIFIED | Individual source review open | Owner-only execution routes and argv-based code compilation |
| SEC-017 | SQL parameterization | IMPLEMENTED_UNVERIFIED | Individual source review open | owner API validation, Markdown renderer, bounded SQL and escaped UI values |
| SEC-018 | XSS protection | IMPLEMENTED_UNVERIFIED | Individual source review open | owner API validation, Markdown renderer, bounded SQL and escaped UI values |
| SEC-019 | credential storage | IMPLEMENTED_UNVERIFIED | Individual source review open | owner_sessions.py and credential stores |
| SEC-020 | log redaction | IMPLEMENTED_UNVERIFIED | Individual source review open | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-021 | temporary files | IMPLEMENTED_UNVERIFIED | Individual source review open | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-022 | rate limits | IMPLEMENTED_UNVERIFIED | Individual source review open | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-023 | permissions | IMPLEMENTED_UNVERIFIED | Individual source review open | security_events.py, owner_api.py, package_registry.py, vault_backup.py, runtime.py; secure upload promotion, bounded audit and rate limiting; legacy extensions remain explicitly trusted |
| SEC-024 | plugin isolation | IMPLEMENTED_UNVERIFIED | Partially implemented | Declarative packages have an extension boundary. Trusted legacy JavaScript still runs in the app context. |
| SEC-025 | encrypted sync | IMPLEMENTED_UNVERIFIED | Individual source review open | sync_transport.py; Fernet authenticated encryption for WebDAV and direct peers |
| SEC-026 | backup security | IMPLEMENTED_UNVERIFIED | Individual source review open | vault_backup.py, sync_transport.py; validated archive paths and recoverable backup extraction |
| SEC-027 | audit log | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Security activity (`call:openSecurityAudit`) |
| SEC-028 | dependency audit | BLOCKED | Externally blocked | pip-audit unavailable and registry/network access restricted |
| PLUGIN-001 | manifest | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-002 | identifier | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-003 | version | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-004 | publisher | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-005 | min version | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-006 | max version | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-007 | dependency declarations | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-008 | permissions | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-009 | entry point | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-010 | lifecycle | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-011 | installation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-012 | activation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-013 | deactivation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-014 | unloading | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-015 | uninstall | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-016 | configuration | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-017 | storage | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-018 | dependencies | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-019 | version management | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-020 | updates | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-021 | error isolation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-022 | dev mode | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-023 | SDK | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-024 | test utilities | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-025 | note API | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-026 | editor commands | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-027 | themes | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-028 | menus | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-029 | sidebar panels | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-030 | dashboard widgets | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-031 | canvas elements | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-032 | database views | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-033 | reports | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-034 | importers | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-035 | exporters | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-036 | shortcuts | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-037 | workflow actions | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-038 | events | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| PLUGIN-039 | boundary enforcement | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Plugin Studio (`click:fPlug`) |
| MARKET-001 | plugins | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-002 | themes | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-003 | workflows | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-004 | templates | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-005 | search | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-006 | categories | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-007 | filters | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-008 | descriptions | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-009 | screenshots | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-010 | versions | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-011 | compatibility | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-012 | dependency resolution | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-013 | install | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-014 | updates | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-015 | rollback | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-016 | uninstall | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-017 | publisher profiles | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-018 | verification | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-019 | integrity | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-020 | signatures | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-021 | scanning | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-022 | warnings | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-023 | reporting | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-024 | local registry | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| MARKET-025 | remote protocol | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Marketplace (`click:fMarket`) |
| PUBLISH-001 | EPUB | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-002 | book projects | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-003 | chapters | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-004 | ordering | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-005 | metadata | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-006 | author | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-007 | cover | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-008 | contents | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-009 | footnotes | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-010 | bibliography | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-011 | references | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-012 | images | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-013 | PDF | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-014 | HTML | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-015 | Markdown | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-016 | DOCX | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-017 | presentation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-018 | templates | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-019 | print layouts | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-020 | page numbers | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-021 | headers | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-022 | footers | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-023 | typography | VERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-024 | preview | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| PUBLISH-025 | EPUB validation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Books and publishing (`click:fBooks`) |
| UI-001 | tokens | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-002 | components | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-003 | typography | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-004 | spacing | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-005 | light | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-006 | dark | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-007 | system | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-008 | custom themes | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-009 | accents | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-010 | resizing | IMPLEMENTED_UNVERIFIED | Dedicated frontend control inspected | The shell exposes the keyboard-operable sidebar resize handle. |
| UI-011 | panel collapse | IMPLEMENTED_UNVERIFIED | Dedicated frontend control inspected | The shell exposes a sidebar toggle. |
| UI-012 | IDE tabs | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-013 | layouts | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-014 | layout persistence | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-015 | context menus | IMPLEMENTED_UNVERIFIED | Dedicated frontend control inspected | The shared context menu exposes keyboard navigation and focus restoration. |
| UI-016 | command palette | IMPLEMENTED_UNVERIFIED | Dedicated frontend control inspected | The shell palette opens through the header and Control/Command+Option+K. |
| UI-017 | keyboard navigation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Keyboard shortcuts (`settings:Shortcuts`) |
| UI-018 | accessible forms | IMPLEMENTED_UNVERIFIED | Individual source review open | notes.js, workspace_preferences.js and workspace.css; reusable dialogs, keyboard focus, responsive layouts and high-DPI components |
| UI-019 | tooltips | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| UI-020 | empty states | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| UI-021 | loading | IMPLEMENTED_UNVERIFIED | Individual source review open | notes.js request state and background job status |
| UI-022 | errors | IMPLEMENTED_UNVERIFIED | Individual source review open | notes.js request state and background job status |
| UI-023 | progress | IMPLEMENTED_UNVERIFIED | Individual source review open | notes.js request state and background job status |
| UI-024 | toasts | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| UI-025 | confirmations | IMPLEMENTED_UNVERIFIED | Individual source review open | Existing source inspected |
| UI-026 | searchable settings | IMPLEMENTED_UNVERIFIED | Dedicated frontend control inspected | Settings search filters the existing settings sections. Chromium exercised a matching query. |
| UI-027 | responsive | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-028 | high DPI | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-029 | screen reader | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| UI-030 | reduced motion | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Preferences and themes (`settings:Appearance`) |
| DATA-001 | Markdown source of truth | VERIFIED | Individual source review open | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-002 | attachment storage | VERIFIED | Individual source review open | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-003 | derived SQLite schema | VERIFIED | Individual source review open | Test report / benchmark report |
| DATA-004 | migrations | VERIFIED | Individual source review open | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-005 | migration history | VERIFIED | Individual source review open | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-006 | migration backups | VERIFIED | Individual source review open | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-007 | migration validation | VERIFIED | Individual source review open | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-008 | transactional migrations | VERIFIED | Individual source review open | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-009 | foreign keys | VERIFIED | Individual source review open | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-010 | search indexes | VERIFIED | Individual source review open | Test report / benchmark report |
| DATA-011 | search unique constraints | VERIFIED | Individual source review open | Test report / benchmark report |
| DATA-012 | referential integrity | VERIFIED | Individual source review open | Executed note and attachment round-trip, SQLite schema history, validated migration backup, transactional foreign keys, and vault restore |
| DATA-013 | atomic text writes | VERIFIED | Individual source review open | Test report / benchmark report |
| DATA-014 | concurrent writes | IMPLEMENTED_UNVERIFIED | Individual source review open | storage.py, runtime.py, synced_blocks.py, collaboration_store.py and mobile_workspace.py; serialized app note mutations and optimistic revisions |
| DATA-015 | integrity checks | VERIFIED | Registered workflow, individual review open | Storage, backups and updates (`settings:Storage & about`), Database integrity (`call:openStorageHealth`) |
| DATA-016 | backup | VERIFIED | Registered workflow, individual review open | Storage, backups and updates (`settings:Storage & about`) |
| DATA-017 | restore | VERIFIED | Registered workflow, individual review open | Storage, backups and updates (`settings:Storage & about`) |
| DATA-018 | interrupted writes | VERIFIED | Individual source review open | Atomic write interruption and rebuild integration tests; TEST_REPORT.md |
| DATA-019 | derived index recovery | VERIFIED | Individual source review open | Atomic write interruption and rebuild integration tests; TEST_REPORT.md |
| DATA-020 | backward-compatible import | IMPLEMENTED_UNVERIFIED | Individual source review open | local_database.py, vault_backup.py, search.py, workspace_preferences.js; transactional schema history and private recovery copies |
| BUILD-001 | reproducible dependencies | IMPLEMENTED_UNVERIFIED | Internal infrastructure | versioned release metadata and pinned developer dependency installation |
| BUILD-002 | versions | IMPLEMENTED_UNVERIFIED | Internal infrastructure | versioned release metadata and pinned developer dependency installation |
| BUILD-003 | macOS development build | VERIFIED | Internal infrastructure | Test report / benchmark report |
| BUILD-004 | production build | IMPLEMENTED_UNVERIFIED | Internal infrastructure | release_update.py, scripts/release.py, release.json, and repository workflows; release configuration and platform execution pending |
| BUILD-005 | automated tests | VERIFIED | Internal infrastructure | Test report / benchmark report |
| BUILD-006 | Ruff execution | BLOCKED | Externally blocked | Ruff unavailable and registry/network access restricted |
| BUILD-007 | type checker execution | BLOCKED | Externally blocked | mypy unavailable and registry/network access restricted |
| BUILD-008 | pytest execution | BLOCKED | Externally blocked | pytest unavailable and registry/network access restricted; unittest executed |
| BUILD-009 | bundle validation | VERIFIED | Internal infrastructure | Test report / benchmark report |
| BUILD-010 | semantic version | VERIFIED | Internal infrastructure | OpenSSL signed-manifest, artifact digest, reversible bundle swap, and portable archive tests |
| BUILD-011 | update checks | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Storage, backups and updates (`settings:Storage & about`) |
| BUILD-012 | release manifests | VERIFIED | Internal infrastructure | Storage, backups and updates (`settings:Storage & about`) |
| BUILD-013 | artifact checksums | VERIFIED | Internal infrastructure | Storage, backups and updates (`settings:Storage & about`) |
| BUILD-014 | secure updates | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Storage, backups and updates (`settings:Storage & about`) |
| BUILD-015 | signed updates | VERIFIED | Registered workflow, individual review open | Storage, backups and updates (`settings:Storage & about`) |
| BUILD-016 | update validation | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Storage, backups and updates (`settings:Storage & about`) |
| BUILD-017 | rollback | VERIFIED | Registered workflow, individual review open | Storage, backups and updates (`settings:Storage & about`) |
| BUILD-018 | official signing | BLOCKED | Externally blocked | Signing build path implemented; Keychain returned zero valid distribution identities |
| BUILD-019 | notarization | BLOCKED | Externally blocked | Submission and stapling implemented; Apple notary profile, identity and network are required |
| BUILD-020 | Windows packaging | VERIFIED | Individual source review open | OpenSSL signed-manifest, artifact digest, reversible bundle swap, and portable archive tests |
| BUILD-021 | Linux packaging | VERIFIED | Individual source review open | OpenSSL signed-manifest, artifact digest, reversible bundle swap, and portable archive tests |
| BUILD-022 | CI | IMPLEMENTED_UNVERIFIED | Individual source review open | release_update.py, scripts/release.py, release.json, and repository workflows; release configuration and platform execution pending |
| BUILD-023 | CD | IMPLEMENTED_UNVERIFIED | Individual source review open | release_update.py, scripts/release.py, release.json, and repository workflows; release configuration and platform execution pending |
| TEST-001 | storage regression | VERIFIED | Internal infrastructure | Test report / benchmark report |
| TEST-002 | HTTP handler integration | VERIFIED | Internal infrastructure | Test report / benchmark report |
| TEST-003 | SQLite integration | VERIFIED | Internal infrastructure | Test report / benchmark report |
| TEST-004 | Git integration | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-005 | sync integration | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-006 | plugin integration | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-007 | LSP integration | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-008 | browser workflow | VERIFIED | Internal infrastructure | Test report / benchmark report |
| TEST-009 | auth tests | VERIFIED | Internal infrastructure | Test report / benchmark report |
| TEST-010 | path tests | VERIFIED | Internal infrastructure | Test report / benchmark report |
| TEST-011 | concurrent search | VERIFIED | Internal infrastructure | Test report / benchmark report |
| TEST-012 | large datasets | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-013 | large notes | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-014 | canvas performance | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-015 | memory tests | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-016 | crash tests | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-017 | interruption tests | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-018 | corrupt index tests | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-019 | migration failure | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-020 | network failure | VERIFIED | Internal infrastructure | Executed HTTP protocol disconnect and cleanup over a real connected socket pair |
| TEST-021 | sync failure | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-022 | missing tool tests | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-023 | malformed plugin tests | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-024 | expired credentials | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-025 | process failure | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-026 | concurrent edits | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| TEST-027 | disk full | VERIFIED | Internal infrastructure | Executed test_extended_workspace.py; TEST_REPORT.md |
| EXTRA-001 | Project launcher | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project launcher (`extra:launcher`) |
| EXTRA-002 | Code snippet manager | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Code snippets (`extra:snippets`) |
| EXTRA-003 | Environment manager | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Environment manager (`extra:environment`) |
| EXTRA-004 | Port manager | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Ports and process logs (`extra:processes`) |
| EXTRA-005 | Log viewer | IMPLEMENTED_UNVERIFIED | Dedicated frontend control inspected | The Log viewer lists project jobs and opens the existing live stream through the launchpad API. |
| EXTRA-006 | API mock server | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | API mock server (`extra:mock`) |
| EXTRA-007 | Deployment dashboard | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Deployments (`extra:deployments`) |
| EXTRA-008 | Project health dashboard | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project health (`extra:health`) |
| EXTRA-009 | Prompt library | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Prompt library (`extra:prompts`) |
| EXTRA-010 | Codebase context exporter | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Export coding context (`extra:changes-context`) |
| EXTRA-011 | Project checkpoints | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Project checkpoints (`extra:changes-checkpoints`) |
| EXTRA-012 | Patch manager | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Patch manager (`extra:changes-patches`) |
| EXTRA-013 | Live browser preview | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Live browser preview (`extra:preview-live`) |
| EXTRA-014 | Visual website inspector | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Visual website inspector (`extra:preview-inspect`) |
| EXTRA-015 | Feature implementation tracker | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Feature tracker (`extra:features`) |
| EXTRA-016 | Context file manager | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Instruction files (`extra:changes-instructions`) |
| EXTRA-017 | Client portal | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Client portal (`extra:portal`) |
| EXTRA-018 | Proposal and contract generator | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Proposals and agreements (`extra:proposals`) |
| EXTRA-019 | Hourly billing and invoicing | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Hourly billing (`extra:billing`) |
| EXTRA-020 | Payment tracker | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Payment tracker (`extra:payments`) |
| EXTRA-021 | Project quotation calculator | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Quotation calculator (`extra:quotation`) |
| EXTRA-022 | Portfolio builder | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Portfolio (`extra:portfolio`) |
| EXTRA-023 | Job application tracker | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Job applications (`extra:applications`) |
| EXTRA-024 | ATS-friendly resume builder | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Resumes (`extra:resumes`) |
| EXTRA-025 | Resume version manager | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Resumes (`extra:resumes`) |
| EXTRA-026 | Referral tracker | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Referrals (`extra:referrals`) |
| EXTRA-027 | Interview preparation workspace | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Interview preparation (`extra:interviews`) |
| EXTRA-028 | Coding practice tracker | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Coding practice (`extra:practice`) |
| EXTRA-029 | Meeting workspace | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Meeting notes (`extra:meetings`) |
| EXTRA-030 | Daily standup generator | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Daily standup (`extra:standup`) |
| EXTRA-031 | Timesheet management | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Timesheets (`extra:timesheets`) |
| EXTRA-032 | Work journal | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Work journal (`extra:journal`) |
| EXTRA-033 | Team knowledge base | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Team knowledge base (`extra:knowledge`) |
| EXTRA-034 | Professional report builder | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Professional reports (`extra:report_builder`) |
| UTIL-001 | read-only disk inventory, history and duplicate report | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| UTIL-002 | read-only local system metrics and process inventory | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| UTIL-003 | multiline calculation documents, variables and offline units | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| UTIL-004 | user-initiated delayed screenshots | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| UTIL-005 | undoable rotate, flip and resize plus multi-format image export | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| UTIL-006 | on-demand local text clipboard shelf | IMPLEMENTED_UNVERIFIED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLN-001 | System storage analysis | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-002 | Application cache analysis | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-003 | Application cache cleanup | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-004 | Temporary file cleanup | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-005 | Application log analysis | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-006 | Application log cleanup | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-007 | Browser cache analysis | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-008 | Browser cache cleanup | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-009 | Large file finder | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-010 | Old file finder | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-011 | Duplicate file finder | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-012 | Application uninstaller | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-013 | Application leftover detection | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-014 | Downloads cleanup | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-015 | Trash management | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-016 | Startup application management | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-017 | Login item management | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-018 | Background process management | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-019 | Storage optimization recommendations | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-020 | Cleanup history | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-021 | Scheduled cleanup | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-022 | File exclusions | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-023 | Cleanup preview | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-024 | Estimated recoverable space | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-025 | Safe move to Trash | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-026 | File recovery | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-027 | Require explicit authorization for personal files | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| CLN-028 | Protect system files | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| SHOT-001 | Fullscreen screenshot | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-002 | Window screenshot | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-003 | Region screenshot | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-004 | Scrolling screenshot on supported surfaces | IMPLEMENTED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-005 | Delayed screenshot | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-006 | Screenshot history | IMPLEMENTED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-007 | Floating screenshot preview | IMPLEMENTED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-008 | Image annotation | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-009 | Arrow | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-010 | Rectangle | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-011 | Circle | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-012 | Highlight | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-013 | Text | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-014 | Blur | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-015 | Pixelation | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-016 | Redaction | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-017 | Screenshot OCR | IMPLEMENTED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-018 | Screenshot pinning | IMPLEMENTED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-019 | Screen recording | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-020 | Window recording | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-021 | Region recording | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-022 | Microphone recording | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-023 | System audio recording | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-024 | Webcam overlay | IMPLEMENTED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-025 | GIF recording | IMPLEMENTED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-026 | Video trimming | IMPLEMENTED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-027 | Recording quality control | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-028 | Custom screenshot shortcuts | IMPLEMENTED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-029 | Copy to clipboard | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-030 | Local image export | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-031 | Local recording export | EXISTING | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| SHOT-032 | Optional sharing | IMPLEMENTED | Registered workflow, individual review open | Screen capture (`lazy:capture`) |
| LAUNCH-001 | System-wide app search | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-002 | File search | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-003 | Folder search | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-004 | Document content search | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-005 | Browser bookmark search | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-006 | Quick calculations | EXISTING | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-007 | Clipboard search | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-008 | Application launching | EXISTING | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-009 | File actions | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-010 | Custom search providers | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-011 | Custom commands | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-012 | Workflow creation | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-013 | Script execution | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-014 | Search aliases | EXISTING | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-015 | Recent items | EXISTING | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-016 | Frequently used actions | EXISTING | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-017 | Global launcher shortcut | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-018 | Keyboard navigation | EXISTING | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-019 | Result previews | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| LAUNCH-020 | Quick actions without opening main window | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-001 | Global command palette | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-002 | System-wide command invocation | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-003 | Application commands | EXISTING | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-004 | Custom commands | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-005 | Extension commands | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-006 | Quick links | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-007 | Floating notes | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-008 | Quick calculations | EXISTING | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-009 | System controls | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-010 | Window commands | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-011 | Clipboard commands | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-012 | File management commands | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-013 | Command aliases | EXISTING | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-014 | Command favorites | EXISTING | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-015 | Command history | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-016 | Custom command shortcuts | EXISTING | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-017 | Extension API integration | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-018 | Context-aware actions | IMPLEMENTED | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| CMD-019 | Unified launcher and command palette | EXISTING | Registered workflow, individual review open | Launcher and command center (`call:commandCenter`) |
| INPUT-001 | Trackpad gestures | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-002 | Mouse button mapping | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-003 | Keyboard shortcut customization | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-004 | App-specific gestures | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-005 | Global gestures | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-006 | Multi-action gestures | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-007 | Window snapping gestures | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-008 | Shortcut sequences | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-009 | Gesture profiles | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-010 | Profile import | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-011 | Profile export | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-012 | Conditional gesture actions | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-013 | Trigger scripts | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-014 | Trigger workflows | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-015 | Native gesture events | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-016 | Gesture permission management | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| INPUT-017 | Disable custom gestures | IMPLEMENTED | Registered workflow, individual review open | Gestures and shortcuts (`call:inputProfiles`) |
| MACRO-001 | Macro creation | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-002 | Record macro | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-003 | Play macro | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-004 | Visual automation editor | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-005 | Sequential actions | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-006 | Conditional actions | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-007 | Loops | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-008 | Variables | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-009 | Launch application | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-010 | Keyboard actions | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-011 | Mouse actions | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-012 | File operations | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-013 | Clipboard operations | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-014 | Scheduled execution | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-015 | App triggers | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-016 | File triggers | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-017 | Custom scripts | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-018 | Macro groups | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-019 | Macro templates | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-020 | Execution history | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-021 | Error handling | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-022 | Retry failed actions | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-023 | Emergency stop | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-024 | Authorize sensitive actions | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| MACRO-025 | Authorize destructive actions | IMPLEMENTED | Registered workflow, individual review open | Macros and workflows (`call:macros`) |
| ORG-001 | Folder monitoring | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-002 | File classification | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-003 | Naming rules | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-004 | Automatic rename | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-005 | Move files | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-006 | Copy files | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-007 | Tag files | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-008 | Archive files | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-009 | Rule duplicate detection | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-010 | Age conditions | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-011 | Size conditions | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-012 | Type conditions | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-013 | Metadata conditions | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-014 | Content conditions | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-015 | Scheduled organization | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-016 | Rule priority | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-017 | Rule chaining | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-018 | Rule preview | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-019 | Dry run | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-020 | Organization history | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-021 | Undo organization | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| ORG-022 | Recover files | IMPLEMENTED | Registered workflow, individual review open | File organizer (`call:organizeFiles`) |
| BAR-001 | Menu item discovery via public APIs | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-002 | Menu item organization | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-003 | Hidden groups | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-004 | Expandable sections | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-005 | Always-visible items | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-006 | App-specific profiles | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-007 | Menu bar search | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-008 | Menu bar shortcuts | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-009 | Tray integration | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-010 | Menu bar widgets | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-011 | Tool quick access | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-012 | CPU widget | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-013 | RAM widget | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-014 | Battery widget | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-015 | Network widget | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-016 | Widget ordering | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| BAR-017 | Respect public API limits | IMPLEMENTED | Registered workflow, individual review open | Menu bar manager (`call:menuManager`) |
| CLIP-001 | Clipboard history | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-002 | Text entry | EXISTING | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-003 | Image entry | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-004 | File entry | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-005 | Rich text entry | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-006 | Search saved entries | EXISTING | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-007 | Categories | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-008 | Pinned entries | EXISTING | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-009 | Collections | EXISTING | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-010 | Entry preview | EXISTING | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-011 | Paste plain text | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-012 | Paste transformations | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-013 | Duplicate filtering | EXISTING | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-014 | Configurable retention | EXISTING | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-015 | Sensitive app exclusions | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-016 | Password detection | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-017 | Secret detection | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-018 | Automatic sensitive item expiration | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-019 | Optional encrypted clipboard sync | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-020 | Global clipboard shortcut | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-021 | Transparent monitoring status | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-022 | Configurable monitoring | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| CLIP-023 | Privacy-preserving capture | IMPLEMENTED | Registered workflow, individual review open | Clipboard shelf (`call:clipboardShelf`) |
| WIN-001 | Snap left | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-002 | Snap right | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-003 | Snap top | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-004 | Snap bottom | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-005 | Quarter layouts | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-006 | Third layouts | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-007 | Center window | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-008 | Maximize | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-009 | Restore | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-010 | Custom width and height | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-011 | Custom position | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-012 | Drag-to-edge snapping | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-013 | Keyboard window commands | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-014 | Multi-monitor support | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-015 | Move between displays | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-016 | Save layouts | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-017 | Per-app layouts | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-018 | Restore workspace | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-019 | Layout presets | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-020 | Floating window controls | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-021 | Native accessibility API | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| WIN-022 | Native window API | IMPLEMENTED | Registered workflow, individual review open | Window manager (`call:windowLayouts`) |
| DISK-001 | Disk usage scan | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-002 | Folder sizes | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-003 | Interactive sunburst | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-004 | Treemap | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-005 | Storage categories | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-006 | Large file discovery | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-007 | Duplicate analysis | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-008 | External drives | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-009 | Hidden files | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-010 | Type distribution | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-011 | Storage history | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-012 | Storage comparison | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-013 | Search | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-014 | Filter | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-015 | File preview | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-016 | Reveal in file manager | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-017 | Safe cleanup integration | IMPLEMENTED | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-018 | Export report | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-019 | Cancel scan | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| DISK-020 | Nonblocking background scan | EXISTING | Registered workflow, individual review open | Disk analyzer (`call:diskInventory`) |
| MON-001 | CPU utilization | EXISTING | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-002 | Per-core CPU utilization | EXISTING | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-003 | GPU utilization where available | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-004 | Memory usage | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-005 | Swap usage | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-006 | Disk activity | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-007 | Disk capacity | EXISTING | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-008 | Upload rate | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-009 | Download rate | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-010 | Battery percentage | EXISTING | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-011 | Battery health | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-012 | Battery cycles | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-013 | Charging status | EXISTING | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-014 | Temperature where available | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-015 | Fan speed where available | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-016 | Running processes | EXISTING | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-017 | Per-application resources | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-018 | System uptime | EXISTING | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-019 | Historical charts | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-020 | Refresh interval | EXISTING | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-021 | Resource alerts | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-022 | Menu bar widgets | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-023 | System tray widgets | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-024 | Process search | EXISTING | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-025 | Process sorting | EXISTING | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-026 | Safe process termination | IMPLEMENTED | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-027 | Export diagnostics | EXISTING | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| MON-028 | Stop polling when closed | EXISTING | Registered workflow, individual review open | System monitor (`call:systemMonitor`) |
| TEXT-001 | System-wide abbreviations | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-002 | Automatic expansion | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-003 | Snippet collections | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-004 | Dynamic placeholders | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-005 | Date variable | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-006 | Time variable | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-007 | Clipboard variable | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-008 | Cursor positioning | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-009 | Fill-in templates | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-010 | Email templates | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-011 | Code templates | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-012 | App-specific snippets | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-013 | Case-sensitive triggers | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-014 | Expansion statistics | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-015 | Import snippets | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-016 | Export snippets | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-017 | Optional encrypted snippet sync | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-018 | Global snippet search | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TEXT-019 | Suppress in detectable password fields | IMPLEMENTED | Registered workflow, individual review open | Text expansion (`call:textExpansion`) |
| TASK-001 | Inbox | IMPLEMENTED | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-002 | Today | IMPLEMENTED | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-003 | Upcoming | IMPLEMENTED | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-004 | Anytime | IMPLEMENTED | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-005 | Someday | IMPLEMENTED | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-006 | Projects | EXISTING | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| TASK-007 | Areas | IMPLEMENTED | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-008 | Subtasks | EXISTING | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-009 | Checklists | IMPLEMENTED | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-010 | Recurrence | EXISTING | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-011 | Deadlines | EXISTING | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-012 | Priorities | EXISTING | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-013 | Tags | EXISTING | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-014 | Reminders | EXISTING | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-015 | Calendar integration | IMPLEMENTED | Registered workflow, individual review open | Project calendar (`project:calendar`) |
| TASK-016 | Drag-and-drop organization | IMPLEMENTED | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-017 | Quick capture | IMPLEMENTED | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-018 | Natural-language dates | IMPLEMENTED | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-019 | Dependencies | EXISTING | Registered workflow, individual review open | Task dependencies (`project:dependencies`) |
| TASK-020 | Task history | IMPLEMENTED | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-021 | Completed archive | IMPLEMENTED | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-022 | Progress statistics | EXISTING | Registered workflow, individual review open | Project dashboard (`project:dashboard`) |
| TASK-023 | Cross-device task sync | IMPLEMENTED | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-024 | Reuse project records | EXISTING | Registered workflow, individual review open | Project tasks (`project:list`) |
| TASK-025 | Reuse productivity records | EXISTING | Registered workflow, individual review open | Project tasks (`project:list`) |
| XFER-001 | FTP | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-002 | FTPS | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-003 | SFTP | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-004 | SCP | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-005 | WebDAV | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-006 | S3-compatible storage | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-007 | Local browsing | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-008 | Remote browsing | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-009 | Dual-pane management | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-010 | Upload queue | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-011 | Download queue | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-012 | Parallel transfers | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-013 | Progress | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-014 | Pause where supported | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-015 | Resume where supported | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-016 | Retries | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-017 | History | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-018 | Profiles | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-019 | Secure credentials | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-020 | Remote editing | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-021 | Remote folder creation | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-022 | Remote permissions | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-023 | Directory synchronization | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-024 | Verification | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-025 | Conflict resolution | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-026 | Bandwidth control | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-027 | Prefer encrypted connections | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| XFER-028 | Insecure connection warning | IMPLEMENTED | Registered workflow, individual review open | File transfers (`call:openTransfers`) |
| NET-001 | Active connections | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-002 | Application-specific connections | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-003 | Incoming traffic statistics | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-004 | Outgoing traffic statistics | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-005 | Destination hostname | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-006 | Destination IP | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-007 | Connection history | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-008 | Network usage charts | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-009 | Application bandwidth | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-010 | Domain filtering | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-011 | IP filtering | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-012 | App-specific rules | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-013 | Allow rules | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-014 | Deny rules | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-015 | Temporary permissions | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-016 | Connection alerts | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-017 | Network profiles | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-018 | Rule import | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-019 | Rule export | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-020 | DNS diagnostics | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-021 | Network activity reports | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-022 | Enforcement via public APIs | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-023 | Authorized macOS Network Extension deployment | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| NET-024 | Confirm enforcement before showing blocked state | IMPLEMENTED | Registered workflow, individual review open | Network activity (`call:openNetworkActivity`) |
| IMG-001 | Open image | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`), Screen capture (`lazy:capture`) |
| IMG-002 | Export image | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`), Screen capture (`lazy:capture`) |
| IMG-003 | Crop | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`), Screen capture (`lazy:capture`) |
| IMG-004 | Resize | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`), Screen capture (`lazy:capture`) |
| IMG-005 | Rotate | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`), Screen capture (`lazy:capture`) |
| IMG-006 | Flip | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`), Screen capture (`lazy:capture`) |
| IMG-007 | Layers | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-008 | Layer groups | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-009 | Layer opacity | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-010 | Blend modes | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-011 | Selection tools | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-012 | Masks | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-013 | Drawing tools | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-014 | Brushes | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-015 | Eraser | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-016 | Shapes | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-017 | Text layers | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-018 | Color picker | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-019 | Gradients | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-020 | Exposure | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-021 | Contrast | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-022 | Saturation | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-023 | Color balance | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-024 | Curves | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-025 | Levels | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-026 | Blur | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-027 | Sharpen | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-028 | Image filters | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-029 | Background removal where supported | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-030 | Retouching | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-031 | Undo | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-032 | Redo | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-033 | Non-destructive editing | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-034 | Batch processing | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-035 | PNG export | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-036 | JPEG export | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-037 | WebP export | EXISTING | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-038 | Other supported export formats | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-039 | Hardware acceleration | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| IMG-040 | Dedicated professional workspace | IMPLEMENTED | Registered workflow, individual review open | Image studio (`call:openImageStudio`) |
| AUDIO-001 | Microphone recording | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-002 | System audio recording | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-003 | Application audio where supported | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-004 | Multiple sources | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-005 | Audio mixer | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-006 | Input gain | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-007 | Volume controls | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-008 | Level meters | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-009 | Waveform | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-010 | Input monitoring | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-011 | Pause recording | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-012 | Resume recording | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-013 | Scheduled recording | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-014 | Audio trim | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-015 | Normalization | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-016 | Noise reduction | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-017 | Equalizer | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-018 | Compression | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-019 | Recording presets | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-020 | Recording history | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-021 | WAV export | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-022 | MP3 export | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-023 | AAC export | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-024 | Other supported exports | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-025 | Native audio APIs | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-026 | Capture permission | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| AUDIO-027 | Active recording indicator | IMPLEMENTED | Registered workflow, individual review open | Audio studio (`call:openAudioStudio`) |
| MD-001 | Live rendering | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-002 | WYSIWYG editing | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-003 | Source mode | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-004 | Split preview | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-005 | Focus mode | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-006 | Typewriter mode | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-007 | Outline | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-008 | Tables | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-009 | Code blocks | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-010 | Syntax highlighting | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-011 | Math rendering | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-012 | LaTeX | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-013 | Mermaid diagrams | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-014 | Footnotes | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-015 | Citations | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-016 | Front matter | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-017 | Embedded images | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-018 | Internal links | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-019 | Backlinks | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-020 | Document themes | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-021 | Custom CSS | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-022 | PDF export | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-023 | HTML export | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-024 | DOCX export | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-025 | Print layouts | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-026 | Word count | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-027 | Reading time | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-028 | Document statistics | IMPLEMENTED | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-029 | Autosave | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| MD-030 | Revision history | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`), Note history (`note:bHist`) |
| MD-031 | Reuse existing editor | EXISTING | Registered workflow, individual review open | Markdown source (`note:bSource`) |
| FOCUS-001 | Pomodoro timer | EXISTING | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-002 | Custom sessions | EXISTING | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-003 | Short breaks | EXISTING | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-004 | Long breaks | EXISTING | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-005 | Session history | EXISTING | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-006 | Productivity statistics | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-007 | Daily goals | EXISTING | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-008 | App blocking | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-009 | Website blocking | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-010 | Scheduled sessions | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-011 | Focus profiles | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-012 | App allowlist | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-013 | Website allowlist | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-014 | Ambient sounds | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-015 | Notifications | EXISTING | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-016 | Menu bar timer | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-017 | Tray timer | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-018 | Focus sync | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-019 | Task integration | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-020 | Project integration | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-021 | Supported blocking API | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-022 | End blocking session | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| FOCUS-023 | Disable blocking | IMPLEMENTED | Registered workflow, individual review open | Focus sessions (`call:focusSessions`) |
| CALC-001 | Natural-language math | IMPLEMENTED | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-002 | Multiline calculations | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-003 | Variables | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-004 | Previous answer | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-005 | Percentages | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-006 | Unit conversions | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-007 | Currency conversion | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-008 | Date calculations | IMPLEMENTED | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-009 | Time calculations | IMPLEMENTED | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-010 | Financial calculations | IMPLEMENTED | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-011 | Interest | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-012 | Loans | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-013 | Tax | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-014 | Profit margin | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-015 | Scientific functions | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-016 | Programmer operations | IMPLEMENTED | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-017 | Calculation history | IMPLEMENTED | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-018 | Saved documents | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-019 | Inline results | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-020 | Live recalculation | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-021 | Export calculation report | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-022 | Deterministic parser | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-023 | Exchange-rate source | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-024 | Exchange-rate timestamp | IMPLEMENTED | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| CALC-025 | Offline rate indication | EXISTING | Registered workflow, individual review open | Calculation documents (`call:calculations`) |
| INTEG-001 | System Utilities category | IMPLEMENTED | Individual source review open | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-002 | Automation category | IMPLEMENTED | Individual source review open | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-003 | Window Management category | IMPLEMENTED | Individual source review open | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-004 | Capture and Recording category | IMPLEMENTED | Individual source review open | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-005 | File Management category | IMPLEMENTED | Individual source review open | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-006 | Network and Security category | IMPLEMENTED | Individual source review open | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-007 | Creative Studio category | IMPLEMENTED | Individual source review open | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-008 | Productivity category | IMPLEMENTED | Individual source review open | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-009 | Registry coverage | IMPLEMENTED | Individual source review open | frontend_audit.py checks every commercial ID against registered destinations |
| INTEG-010 | Primary navigation access | EXISTING | Individual source review open | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-011 | Contextual sidebar access | EXISTING | Individual source review open | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-012 | All Tools access | EXISTING | Individual source review open | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-013 | Global search access | EXISTING | Individual source review open | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-014 | Command palette access | EXISTING | Individual source review open | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-015 | Favorites access | EXISTING | Individual source review open | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-016 | Pinned tools access | EXISTING | Individual source review open | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-017 | Shortcut access | EXISTING | Individual source review open | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-018 | Dedicated frontend per tool | DEFERRED | Individual source review open | — |
| INTEG-019 | Backend per tool | DEFERRED | Individual source review open | — |
| INTEG-020 | Native adapters where necessary | DEFERRED | Individual source review open | — |
| INTEG-021 | Persistent settings | DEFERRED | Individual source review open | — |
| INTEG-022 | Functional controls | DEFERRED | Individual source review open | — |
| INTEG-023 | Permission controls | DEFERRED | Individual source review open | — |
| INTEG-024 | Loading states | DEFERRED | Individual source review open | — |
| INTEG-025 | Empty states | DEFERRED | Individual source review open | — |
| INTEG-026 | Error handling | DEFERRED | Individual source review open | — |
| INTEG-027 | Progress | DEFERRED | Individual source review open | — |
| INTEG-028 | Relevant history | DEFERRED | Individual source review open | — |
| INTEG-029 | Configuration | DEFERRED | Individual source review open | — |
| INTEG-030 | Reuse existing functionality | DEFERRED | Individual source review open | — |
| DESIGN-001 | Luxury Minimal | EXISTING | Individual source review open | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-002 | Old Money | EXISTING | Individual source review open | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-003 | Modern Streetwear | EXISTING | Individual source review open | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-004 | Quiet Luxury | EXISTING | Individual source review open | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-005 | Royal Premium | EXISTING | Individual source review open | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-006 | OLED Black | EXISTING | Individual source review open | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-007 | Pure Light | EXISTING | Individual source review open | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-008 | Graphite | EXISTING | Individual source review open | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-009 | Monochrome | EXISTING | Individual source review open | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-010 | Satoshi | IMPLEMENTED | Individual source review open | highh_theme.css display headings use locally installed Satoshi with sans fallback. Font binaries not supplied. |
| DESIGN-011 | Inter | EXISTING | Individual source review open | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-012 | Hairline borders | EXISTING | Individual source review open | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-013 | Subtle shadows | EXISTING | Individual source review open | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-014 | Consistent icons | EXISTING | Individual source review open | highh_components.js shared SVG icon set |
| DESIGN-015 | Professional visualizations | DEFERRED | Individual source review open | — |
| DESIGN-016 | Resizable panels | IMPLEMENTED | Individual source review open | workspace_support.js keyboard and pointer sizing with saved widths, application_shell.js sidebar handle |
| DESIGN-017 | Contextual toolbars | DEFERRED | Individual source review open | — |
| DESIGN-018 | Bento layouts where appropriate | DEFERRED | Individual source review open | — |
| DESIGN-019 | Smooth transitions | DEFERRED | Individual source review open | — |
| DESIGN-020 | Consistent spacing | EXISTING | Individual source review open | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-021 | Dark mode | EXISTING | Individual source review open | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-022 | Light mode | EXISTING | Individual source review open | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-023 | Custom accents | EXISTING | Individual source review open | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-024 | Reduced motion | EXISTING | Individual source review open | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-025 | Selective glass | DEFERRED | Individual source review open | — |
| DESIGN-026 | Selective gradients | DEFERRED | Individual source review open | — |
| DESIGN-027 | Selective textures | DEFERRED | Individual source review open | — |
| DESIGN-028 | Selective animation | DEFERRED | Individual source review open | — |
| DESIGN-029 | Workflow-specific workspaces | DEFERRED | Individual source review open | — |
| DESIGN-030 | Screen alignment | DEFERRED | Individual source review open | — |
| CORE-001 | Shared business logic | DEFERRED | Individual source review open | — |
| CORE-002 | Shared components | DEFERRED | Individual source review open | — |
| CORE-003 | Shared storage interfaces | DEFERRED | Individual source review open | — |
| CORE-004 | Platform capabilities | DEFERRED | Individual source review open | — |
| CORE-005 | Native integration adapters | DEFERRED | Individual source review open | — |
| CORE-006 | Credential abstraction | DEFERRED | Individual source review open | — |
| CORE-007 | Permission abstraction | DEFERRED | Individual source review open | — |
| CORE-008 | Packaging separation | DEFERRED | Individual source review open | — |
| CORE-009 | Update abstraction | DEFERRED | Individual source review open | — |
| CORE-010 | Capability matrix | DEFERRED | Individual source review open | — |
| APPLE-001 | ARM64 | EXISTING | Individual source review open | runtime.assemble_app builds both macOS architectures and joins slices with lipo. Linked locally. Intel runtime unverified. |
| APPLE-002 | Intel x64 | EXISTING | Individual source review open | runtime.assemble_app builds both macOS architectures and joins slices with lipo. Linked locally. Intel runtime unverified. |
| APPLE-003 | Universal builds | EXISTING | Individual source review open | runtime.assemble_app builds both macOS architectures and joins slices with lipo. Linked locally. Intel runtime unverified. |
| APPLE-004 | App bundle | EXISTING | Individual source review open | runtime.assemble_app builds both macOS architectures and joins slices with lipo. Linked locally. Intel runtime unverified. |
| APPLE-005 | DMG | DEFERRED | Individual source review open | — |
| APPLE-006 | Menu bar | DEFERRED | Individual source review open | — |
| APPLE-007 | Notifications | DEFERRED | Individual source review open | — |
| APPLE-008 | Share menus | DEFERRED | Individual source review open | — |
| APPLE-009 | Finder | DEFERRED | Individual source review open | — |
| APPLE-010 | Global shortcuts | DEFERRED | Individual source review open | — |
| APPLE-011 | Keychain | DEFERRED | Individual source review open | — |
| APPLE-012 | Accessibility | DEFERRED | Individual source review open | — |
| APPLE-013 | ScreenCaptureKit | DEFERRED | Individual source review open | — |
| APPLE-014 | Native audio | DEFERRED | Individual source review open | — |
| APPLE-015 | Network Extension APIs | IMPLEMENTED | Individual source review open | NetworkFilter.swift and system.swift · linked universal target, deployment and enforcement unverified |
| APPLE-016 | File dialogs | DEFERRED | Individual source review open | — |
| APPLE-017 | Automatic updates | DEFERRED | Individual source review open | — |
| APPLE-018 | Code signing | BLOCKED | Externally blocked | Requires a Developer ID signing identity. |
| APPLE-019 | Notarization | BLOCKED | Externally blocked | Requires Apple notary credentials and a signed build. |
| PC-001 | x64 | DEFERRED | Individual source review open | — |
| PC-002 | ARM64 | DEFERRED | Individual source review open | — |
| PC-003 | Native packaging | DEFERRED | Individual source review open | — |
| PC-004 | EXE | DEFERRED | Individual source review open | — |
| PC-005 | MSI or MSIX | DEFERRED | Individual source review open | — |
| PC-006 | Portable distribution | DEFERRED | Individual source review open | — |
| PC-007 | Credential Manager | DEFERRED | Individual source review open | — |
| PC-008 | Notifications | DEFERRED | Individual source review open | — |
| PC-009 | System tray | DEFERRED | Individual source review open | — |
| PC-010 | Explorer | DEFERRED | Individual source review open | — |
| PC-011 | Global shortcuts | DEFERRED | Individual source review open | — |
| PC-012 | Window management | DEFERRED | Individual source review open | — |
| PC-013 | Screen capture | DEFERRED | Individual source review open | — |
| PC-014 | Audio capture | DEFERRED | Individual source review open | — |
| PC-015 | Process monitoring | DEFERRED | Individual source review open | — |
| PC-016 | Firewall | DEFERRED | Individual source review open | — |
| PC-017 | Updates | DEFERRED | Individual source review open | — |
| PC-018 | Code signing | DEFERRED | Individual source review open | — |
| LIN-001 | x64 | DEFERRED | Individual source review open | — |
| LIN-002 | ARM64 where practical | DEFERRED | Individual source review open | — |
| LIN-003 | AppImage | DEFERRED | Individual source review open | — |
| LIN-004 | DEB | DEFERRED | Individual source review open | — |
| LIN-005 | RPM | DEFERRED | Individual source review open | — |
| LIN-006 | Portable builds | DEFERRED | Individual source review open | — |
| LIN-007 | Desktop entry | DEFERRED | Individual source review open | — |
| LIN-008 | Tray | DEFERRED | Individual source review open | — |
| LIN-009 | Notifications | DEFERRED | Individual source review open | — |
| LIN-010 | Secret Service | DEFERRED | Individual source review open | — |
| LIN-011 | File manager | DEFERRED | Individual source review open | — |
| LIN-012 | System monitoring | DEFERRED | Individual source review open | — |
| LIN-013 | Process management | DEFERRED | Individual source review open | — |
| LIN-014 | Global shortcuts | DEFERRED | Individual source review open | — |
| LIN-015 | X11 | DEFERRED | Individual source review open | — |
| LIN-016 | Wayland | DEFERRED | Individual source review open | — |
| LIN-017 | Desktop portals | DEFERRED | Individual source review open | — |
| LIN-018 | Screen capture | DEFERRED | Individual source review open | — |
| LIN-019 | Audio capture | DEFERRED | Individual source review open | — |
| LIN-020 | Updates | DEFERRED | Individual source review open | — |
| IOS-001 | Native iPhone UI | DEFERRED | Individual source review open | — |
| IOS-002 | Native iPad UI | DEFERRED | Individual source review open | — |
| IOS-003 | Notes | DEFERRED | Individual source review open | — |
| IOS-004 | Documents | DEFERRED | Individual source review open | — |
| IOS-005 | Tasks | DEFERRED | Individual source review open | — |
| IOS-006 | Calendar | DEFERRED | Individual source review open | — |
| IOS-007 | Projects | DEFERRED | Individual source review open | — |
| IOS-008 | Knowledge management | DEFERRED | Individual source review open | — |
| IOS-009 | File browsing | DEFERRED | Individual source review open | — |
| IOS-010 | Productivity tools | DEFERRED | Individual source review open | — |
| IOS-011 | Professional workspaces | DEFERRED | Individual source review open | — |
| IOS-012 | Permitted clipboard actions | DEFERRED | Individual source review open | — |
| IOS-013 | Scanning | DEFERRED | Individual source review open | — |
| IOS-014 | Image editing | DEFERRED | Individual source review open | — |
| IOS-015 | Audio recording | DEFERRED | Individual source review open | — |
| IOS-016 | Focus timers | DEFERRED | Individual source review open | — |
| IOS-017 | Calculator | DEFERRED | Individual source review open | — |
| IOS-018 | Offline access | DEFERRED | Individual source review open | — |
| IOS-019 | Sync | DEFERRED | Individual source review open | — |
| IOS-020 | Face ID | DEFERRED | Individual source review open | — |
| IOS-021 | Touch ID | DEFERRED | Individual source review open | — |
| IOS-022 | Keychain | DEFERRED | Individual source review open | — |
| IOS-023 | Notifications | DEFERRED | Individual source review open | — |
| IOS-024 | Share extension | DEFERRED | Individual source review open | — |
| IOS-025 | Home widgets | DEFERRED | Individual source review open | — |
| IOS-026 | Apple Pencil | DEFERRED | Individual source review open | — |
| IOS-027 | Split view | DEFERRED | Individual source review open | — |
| IOS-028 | Multitasking | DEFERRED | Individual source review open | — |
| IOS-029 | Restrict unsupported desktop controls | DEFERRED | Individual source review open | — |
| DROID-001 | Native phones | DEFERRED | Individual source review open | — |
| DROID-002 | Native tablets | DEFERRED | Individual source review open | — |
| DROID-003 | Adaptive layout | DEFERRED | Individual source review open | — |
| DROID-004 | Notes | DEFERRED | Individual source review open | — |
| DROID-005 | Documents | DEFERRED | Individual source review open | — |
| DROID-006 | Tasks | DEFERRED | Individual source review open | — |
| DROID-007 | Projects | DEFERRED | Individual source review open | — |
| DROID-008 | Knowledge management | DEFERRED | Individual source review open | — |
| DROID-009 | Professional workspaces | DEFERRED | Individual source review open | — |
| DROID-010 | File management | DEFERRED | Individual source review open | — |
| DROID-011 | Document scanning | DEFERRED | Individual source review open | — |
| DROID-012 | Image editing | DEFERRED | Individual source review open | — |
| DROID-013 | Audio recording | DEFERRED | Individual source review open | — |
| DROID-014 | Focus tools | DEFERRED | Individual source review open | — |
| DROID-015 | Calculator | DEFERRED | Individual source review open | — |
| DROID-016 | Offline use | DEFERRED | Individual source review open | — |
| DROID-017 | Sync | DEFERRED | Individual source review open | — |
| DROID-018 | Biometric authentication | DEFERRED | Individual source review open | — |
| DROID-019 | Keystore | DEFERRED | Individual source review open | — |
| DROID-020 | Notifications | DEFERRED | Individual source review open | — |
| DROID-021 | Share targets | DEFERRED | Individual source review open | — |
| DROID-022 | Home widgets | DEFERRED | Individual source review open | — |
| DROID-023 | Permitted background sync | DEFERRED | Individual source review open | — |
| DROID-024 | APK | DEFERRED | Individual source review open | — |
| DROID-025 | AAB | DEFERRED | Individual source review open | — |
| DROID-026 | Storage restrictions | DEFERRED | Individual source review open | — |
| DROID-027 | Accessibility restrictions | DEFERRED | Individual source review open | — |
| DROID-028 | Background execution restrictions | DEFERRED | Individual source review open | — |
| WEBAPP-001 | Responsive desktop | DEFERRED | Individual source review open | — |
| WEBAPP-002 | Tablet layout | DEFERRED | Individual source review open | — |
| WEBAPP-003 | Mobile layout | DEFERRED | Individual source review open | — |
| WEBAPP-004 | Installable PWA | DEFERRED | Individual source review open | — |
| WEBAPP-005 | Service worker | DEFERRED | Individual source review open | — |
| WEBAPP-006 | Offline caching | DEFERRED | Individual source review open | — |
| WEBAPP-007 | Local editing | DEFERRED | Individual source review open | — |
| WEBAPP-008 | Background sync | DEFERRED | Individual source review open | — |
| WEBAPP-009 | Browser notifications | DEFERRED | Individual source review open | — |
| WEBAPP-010 | File import | DEFERRED | Individual source review open | — |
| WEBAPP-011 | File export | DEFERRED | Individual source review open | — |
| WEBAPP-012 | Secure authentication | DEFERRED | Individual source review open | — |
| WEBAPP-013 | Cross-device access | DEFERRED | Individual source review open | — |
| WEBAPP-014 | Shared workspaces | DEFERRED | Individual source review open | — |
| WEBAPP-015 | Productivity tools | DEFERRED | Individual source review open | — |
| WEBAPP-016 | Creative tools | DEFERRED | Individual source review open | — |
| WEBAPP-017 | Developer tools | DEFERRED | Individual source review open | — |
| WEBAPP-018 | Capability detection | DEFERRED | Individual source review open | — |
| WEBAPP-019 | Hide unsupported native controls | DEFERRED | Individual source review open | — |
| EXTN-001 | Chrome | DEFERRED | Individual source review open | — |
| EXTN-002 | Edge | DEFERRED | Individual source review open | — |
| EXTN-003 | Firefox | DEFERRED | Individual source review open | — |
| EXTN-004 | Safari | DEFERRED | Individual source review open | — |
| EXTN-005 | Web clipping | DEFERRED | Individual source review open | — |
| EXTN-006 | Save webpage | DEFERRED | Individual source review open | — |
| EXTN-007 | Save selection | DEFERRED | Individual source review open | — |
| EXTN-008 | Save images | DEFERRED | Individual source review open | — |
| EXTN-009 | Bookmarks | DEFERRED | Individual source review open | — |
| EXTN-010 | Quick notes | DEFERRED | Individual source review open | — |
| EXTN-011 | Screenshots where supported | DEFERRED | Individual source review open | — |
| EXTN-012 | Website blocking | DEFERRED | Individual source review open | — |
| EXTN-013 | Focus integration | DEFERRED | Individual source review open | — |
| EXTN-014 | App search | DEFERRED | Individual source review open | — |
| EXTN-015 | Quick tasks | DEFERRED | Individual source review open | — |
| EXTN-016 | Context menus | DEFERRED | Individual source review open | — |
| EXTN-017 | Secure sync | DEFERRED | Individual source review open | — |
| EXTN-018 | Optional native messaging | DEFERRED | Individual source review open | — |
| EXTN-019 | Least privilege | DEFERRED | Individual source review open | — |
| CRED-001 | Unified storage | DEFERRED | Individual source review open | — |
| CRED-002 | macOS Keychain | DEFERRED | Individual source review open | — |
| CRED-003 | Windows Credential Manager | DEFERRED | Individual source review open | — |
| CRED-004 | Linux Secret Service | DEFERRED | Individual source review open | — |
| CRED-005 | iOS Keychain | DEFERRED | Individual source review open | — |
| CRED-006 | Android Keystore | DEFERRED | Individual source review open | — |
| CRED-007 | Web authentication | DEFERRED | Individual source review open | — |
| CRED-008 | Encrypted web storage | DEFERRED | Individual source review open | — |
| CRED-009 | No plaintext configuration | DEFERRED | Individual source review open | — |
| CRED-010 | No plaintext database credentials | DEFERRED | Individual source review open | — |
| CRED-011 | Credential migration | DEFERRED | Individual source review open | — |
| CRED-012 | Credential rotation | DEFERRED | Individual source review open | — |
| CRED-013 | Credential deletion | DEFERRED | Individual source review open | — |
| DEVICE-001 | Registration | DEFERRED | Individual source review open | — |
| DEVICE-002 | Device management | DEFERRED | Individual source review open | — |
| DEVICE-003 | Encrypted sync | DEFERRED | Individual source review open | — |
| DEVICE-004 | Offline-first edits | DEFERRED | Individual source review open | — |
| DEVICE-005 | Incremental synchronization | DEFERRED | Individual source review open | — |
| DEVICE-006 | Conflict detection | DEFERRED | Individual source review open | — |
| DEVICE-007 | Conflict resolution | DEFERRED | Individual source review open | — |
| DEVICE-008 | Selective sync | DEFERRED | Individual source review open | — |
| DEVICE-009 | Documents | DEFERRED | Individual source review open | — |
| DEVICE-010 | Tasks | DEFERRED | Individual source review open | — |
| DEVICE-011 | Projects | DEFERRED | Individual source review open | — |
| DEVICE-012 | Settings | DEFERRED | Individual source review open | — |
| DEVICE-013 | Themes | DEFERRED | Individual source review open | — |
| DEVICE-014 | Snippets | DEFERRED | Individual source review open | — |
| DEVICE-015 | Clipboard | DEFERRED | Individual source review open | — |
| DEVICE-016 | Version history | DEFERRED | Individual source review open | — |
| DEVICE-017 | Status | DEFERRED | Individual source review open | — |
| DEVICE-018 | Retries | DEFERRED | Individual source review open | — |
| DEVICE-019 | Automatic recovery | DEFERRED | Individual source review open | — |
| DEVICE-020 | Self-hosting | DEFERRED | Individual source review open | — |
| DEVICE-021 | Account-free local use | DEFERRED | Individual source review open | — |
| NATIVE-001 | Notifications | DEFERRED | Individual source review open | — |
| NATIVE-002 | Share menus | DEFERRED | Individual source review open | — |
| NATIVE-003 | System tray | DEFERRED | Individual source review open | — |
| NATIVE-004 | Menu bar | DEFERRED | Individual source review open | — |
| NATIVE-005 | Global shortcuts | DEFERRED | Individual source review open | — |
| NATIVE-006 | File associations | DEFERRED | Individual source review open | — |
| NATIVE-007 | File dialogs | DEFERRED | Individual source review open | — |
| NATIVE-008 | Drag and drop | DEFERRED | Individual source review open | — |
| NATIVE-009 | Biometric auth | DEFERRED | Individual source review open | — |
| NATIVE-010 | Credential storage | DEFERRED | Individual source review open | — |
| NATIVE-011 | Startup integration | DEFERRED | Individual source review open | — |
| NATIVE-012 | Background services | DEFERRED | Individual source review open | — |
| NATIVE-013 | Native widgets | DEFERRED | Individual source review open | — |
| NATIVE-014 | Accessibility | DEFERRED | Individual source review open | — |
| NATIVE-015 | Multiple monitors | DEFERRED | Individual source review open | — |
| NATIVE-016 | Native window management | DEFERRED | Individual source review open | — |
| NATIVE-017 | Explain permissions | DEFERRED | Individual source review open | — |
| DIST-001 | Automatic update checks | DEFERRED | Individual source review open | — |
| DIST-002 | Stable channel | DEFERRED | Individual source review open | — |
| DIST-003 | Beta channel | DEFERRED | Individual source review open | — |
| DIST-004 | Nightly channel | DEFERRED | Individual source review open | — |
| DIST-005 | Release notes | DEFERRED | Individual source review open | — |
| DIST-006 | Update progress | DEFERRED | Individual source review open | — |
| DIST-007 | Signed update manifests | DEFERRED | Individual source review open | — |
| DIST-008 | Package integrity | DEFERRED | Individual source review open | — |
| DIST-009 | Rollback | DEFERRED | Individual source review open | — |
| DIST-010 | Recovery | DEFERRED | Individual source review open | — |
| DIST-011 | Crash diagnostics | DEFERRED | Individual source review open | — |
| DIST-012 | Optional diagnostic reports | DEFERRED | Individual source review open | — |
| DIST-013 | Platform installers | DEFERRED | Individual source review open | — |
| DIST-014 | Reproducible build scripts | DEFERRED | Individual source review open | — |
| DIST-015 | CI build matrix | DEFERRED | Individual source review open | — |
| DIST-016 | CD release automation | DEFERRED | Individual source review open | — |
| DIST-017 | Signing workflows | IMPLEMENTED | Individual source review open | native_share_build.py preflight and inside-out signing, scripts/release.py notary and stapling workflow. Credentials required. |
| DIST-018 | Distribution workflows | DEFERRED | Individual source review open | — |

## API call sites

The inventory compares literal paths in Python, JavaScript and HTML. Dynamic path construction, callbacks and native callers require source inspection.

| Path | Python source | Frontend literal |
| --- | --- | --- |
| `/api/about` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js), [utilities.js](../highhxapp/frontend/utilities.js) |
| `/api/background_jobs` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [disk_workspace.js](../highhxapp/frontend/disk_workspace.js), [workspace_preferences.js](../highhxapp/frontend/workspace_preferences.js) |
| `/api/backup` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/backup_restore` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/backup_reveal` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/backups` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/book_export` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/books` | [runtime.py](../highhxapp/runtime.py) | [book_workspace.js](../highhxapp/frontend/book_workspace.js) |
| `/api/briefing` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/cal` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/cal_test` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/canvas` | [runtime.py](../highhxapp/runtime.py) | [canvas_dialog.js](../highhxapp/frontend/canvas_dialog.js), [canvas_tools.js](../highhxapp/frontend/canvas_tools.js), [canvas_workspace.js](../highhxapp/frontend/canvas_workspace.js), [package_extensions.js](../highhxapp/frontend/package_extensions.js) |
| `/api/canvas_file` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/capture_file` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/capture_workspace` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [capture_workspace.js](../highhxapp/frontend/capture_workspace.js) |
| `/api/clean_orphans` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/cleaner` | [runtime.py](../highhxapp/runtime.py) | [cleaner_workspace.js](../highhxapp/frontend/cleaner_workspace.js) |
| `/api/clip` | [runtime.py](../highhxapp/runtime.py) | [database_views.js](../highhxapp/frontend/database_views.js) |
| `/api/clipboard_sync` | [runtime.py](../highhxapp/runtime.py) | [clipboard_shelf.js](../highhxapp/frontend/clipboard_shelf.js) |
| `/api/clipkey` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/collaboration` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [collaboration_workspace.js](../highhxapp/frontend/collaboration_workspace.js), [workspace_support.js](../highhxapp/frontend/workspace_support.js) |
| `/api/comment` | [runtime.py](../highhxapp/runtime.py) | [database_views.js](../highhxapp/frontend/database_views.js) |
| `/api/comments` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/comments_count` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/config` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js), [utilities.js](../highhxapp/frontend/utilities.js) |
| `/api/conv_do` | [runtime.py](../highhxapp/runtime.py) | [audio_studio.js](../highhxapp/frontend/audio_studio.js), [utilities.js](../highhxapp/frontend/utilities.js) |
| `/api/conv_merge` | [runtime.py](../highhxapp/runtime.py) | [utilities.js](../highhxapp/frontend/utilities.js) |
| `/api/conv_reveal` | [runtime.py](../highhxapp/runtime.py) | [utilities.js](../highhxapp/frontend/utilities.js) |
| `/api/conv_stage` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/conv_targets` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/crm` | [runtime.py](../highhxapp/runtime.py) | [crm_workspace.js](../highhxapp/frontend/crm_workspace.js) |
| `/api/daily` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js), [notes.js](../highhxapp/frontend/notes.js) |
| `/api/database_health` | [runtime.py](../highhxapp/runtime.py) | [workspace_preferences.js](../highhxapp/frontend/workspace_preferences.js) |
| `/api/debug_workspace` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [debug_workspace.js](../highhxapp/frontend/debug_workspace.js) |
| `/api/delete_folder` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/delete_note` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/desktop_apps` | [runtime.py](../highhxapp/runtime.py) | [application_shell.js](../highhxapp/frontend/application_shell.js), [launcher.js](../highhxapp/frontend/launcher.js), [macro_engine.js](../highhxapp/frontend/macro_engine.js) |
| `/api/development_project` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [development_workspace.js](../highhxapp/frontend/development_workspace.js) |
| `/api/diagnostics` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js), [workspace_support.js](../highhxapp/frontend/workspace_support.js) |
| `/api/diagram_render` | [runtime.py](../highhxapp/runtime.py) | [diagram_workspace.js](../highhxapp/frontend/diagram_workspace.js) |
| `/api/discard` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/disk_locations` | [runtime.py](../highhxapp/runtime.py) | [disk_workspace.js](../highhxapp/frontend/disk_workspace.js) |
| `/api/disk_reveal` | [runtime.py](../highhxapp/runtime.py) | [disk_workspace.js](../highhxapp/frontend/disk_workspace.js) |
| `/api/disk_trash` | [runtime.py](../highhxapp/runtime.py) | [disk_workspace.js](../highhxapp/frontend/disk_workspace.js) |
| `/api/docker_workspace` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [docker_workspace.js](../highhxapp/frontend/docker_workspace.js) |
| `/api/empty_trash` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/end_session` | [runtime.py](../highhxapp/runtime.py) | [workspace_platform.js](../highhxapp/frontend/workspace_platform.js) |
| `/api/extract` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/feedback_preview` | [runtime.py](../highhxapp/runtime.py) | [utilities.js](../highhxapp/frontend/utilities.js) |
| `/api/feedback_send` | [runtime.py](../highhxapp/runtime.py) | [utilities.js](../highhxapp/frontend/utilities.js) |
| `/api/finance` | [runtime.py](../highhxapp/runtime.py) | [finance_workspace.js](../highhxapp/frontend/finance_workspace.js) |
| `/api/fs_` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/fs_find` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/fs_grep` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/fs_ls` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/fs_mv` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/fs_new` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/fs_pick` | [runtime.py](../highhxapp/runtime.py) | [clipboard_shelf.js](../highhxapp/frontend/clipboard_shelf.js), [disk_workspace.js](../highhxapp/frontend/disk_workspace.js), [ide.js](../highhxapp/frontend/ide.js), [organizer.js](../highhxapp/frontend/organizer.js), [workspace_developer.js](../highhxapp/frontend/workspace_developer.js) |
| `/api/fs_read` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js), [lsp_editor.js](../highhxapp/frontend/lsp_editor.js) |
| `/api/fs_replace` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/fs_rm` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/fs_write` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/gh` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/git_` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/git_branches` | [runtime.py](../highhxapp/runtime.py) | [git_workspace.js](../highhxapp/frontend/git_workspace.js), [ide.js](../highhxapp/frontend/ide.js) |
| `/api/git_clone` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/git_diff` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/git_do` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/git_hunks` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/git_ident` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/git_init` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/git_log` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/git_publish` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/git_repository_host` | [runtime.py](../highhxapp/runtime.py) | [github_workspace.js](../highhxapp/frontend/github_workspace.js) |
| `/api/git_status` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/git_workspace` | [runtime.py](../highhxapp/runtime.py) | [git_workspace.js](../highhxapp/frontend/git_workspace.js) |
| `/api/history` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/history_get` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/http_workspace` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [http_workspace.js](../highhxapp/frontend/http_workspace.js) |
| `/api/ics` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/ics_open` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/integrations` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js), [integrations.js](../highhxapp/frontend/integrations.js), [notes.js](../highhxapp/frontend/notes.js), [plugins.js](../highhxapp/frontend/plugins.js) |
| `/api/invoices` | [runtime.py](../highhxapp/runtime.py) | [invoice_workspace.js](../highhxapp/frontend/invoice_workspace.js) |
| `/api/language_workspace` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [lsp_editor.js](../highhxapp/frontend/lsp_editor.js), [lsp_workspace.js](../highhxapp/frontend/lsp_workspace.js) |
| `/api/launcher` | [runtime.py](../highhxapp/runtime.py) | [launcher.js](../highhxapp/frontend/launcher.js) |
| `/api/licenses` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/linkinfo` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/lint` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/local_sync` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [sync_workspace.js](../highhxapp/frontend/sync_workspace.js) |
| `/api/mac_test` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/macro_actions` | [runtime.py](../highhxapp/runtime.py) | [macro_engine.js](../highhxapp/frontend/macro_engine.js) |
| `/api/mail` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/mail_get` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/mail_reply` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/mail_test` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/markdown_docx` | [runtime.py](../highhxapp/runtime.py) | [source_editor.js](../highhxapp/frontend/source_editor.js) |
| `/api/menu_readings` | [runtime.py](../highhxapp/runtime.py) | [menu_manager.js](../highhxapp/frontend/menu_manager.js) |
| `/api/mock_workspace` | [runtime.py](../highhxapp/runtime.py) | [workspace_developer.js](../highhxapp/frontend/workspace_developer.js) |
| `/api/move` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/network_activity` | [runtime.py](../highhxapp/runtime.py) | [network_activity.js](../highhxapp/frontend/network_activity.js) |
| `/api/network_databases` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [network_databases.js](../highhxapp/frontend/network_databases.js) |
| `/api/new_folder` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js), [notes.js](../highhxapp/frontend/notes.js), [plugins.js](../highhxapp/frontend/plugins.js) |
| `/api/new_note` | [runtime.py](../highhxapp/runtime.py) | [database_views.js](../highhxapp/frontend/database_views.js), [integrations.js](../highhxapp/frontend/integrations.js), [notes.js](../highhxapp/frontend/notes.js), [plugins.js](../highhxapp/frontend/plugins.js) |
| `/api/note` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/notebooks` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [notebook_workspace.js](../highhxapp/frontend/notebook_workspace.js) |
| `/api/notify` | [runtime.py](../highhxapp/runtime.py) | [plugins.js](../highhxapp/frontend/plugins.js) |
| `/api/notify_test` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/oauth_start` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/open` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/organizer` | [runtime.py](../highhxapp/runtime.py) | [organizer.js](../highhxapp/frontend/organizer.js) |
| `/api/pack_install` | [runtime.py](../highhxapp/runtime.py) | [utilities.js](../highhxapp/frontend/utilities.js) |
| `/api/pack_status` | [runtime.py](../highhxapp/runtime.py) | [utilities.js](../highhxapp/frontend/utilities.js) |
| `/api/package_registry` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [package_extensions.js](../highhxapp/frontend/package_extensions.js) |
| `/api/parse_due` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/pdata` | [runtime.py](../highhxapp/runtime.py) | [plugins.js](../highhxapp/frontend/plugins.js) |
| `/api/periodic` | [runtime.py](../highhxapp/runtime.py) | [note_tabs.js](../highhxapp/frontend/note_tabs.js) |
| `/api/pin` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/ping` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/plugin_delete` | [runtime.py](../highhxapp/runtime.py) | [plugins.js](../highhxapp/frontend/plugins.js) |
| `/api/plugin_revoke` | [runtime.py](../highhxapp/runtime.py) | [plugins.js](../highhxapp/frontend/plugins.js) |
| `/api/plugin_save` | [runtime.py](../highhxapp/runtime.py) | [plugins.js](../highhxapp/frontend/plugins.js) |
| `/api/plugin_trust` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [plugins.js](../highhxapp/frontend/plugins.js) |
| `/api/plugins` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js), [plugins.js](../highhxapp/frontend/plugins.js) |
| `/api/plugins_off` | [runtime.py](../highhxapp/runtime.py) | [plugins.js](../highhxapp/frontend/plugins.js) |
| `/api/plugins_open` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/portable_vault_export` | [runtime.py](../highhxapp/runtime.py) | [vault_workspace.js](../highhxapp/frontend/vault_workspace.js) |
| `/api/portable_vault_import` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [vault_workspace.js](../highhxapp/frontend/vault_workspace.js) |
| `/api/productivity` | [runtime.py](../highhxapp/runtime.py) | [productivity_workspace.js](../highhxapp/frontend/productivity_workspace.js) |
| `/api/professional_workspace` | [runtime.py](../highhxapp/runtime.py) | [workspace_professional.js](../highhxapp/frontend/workspace_professional.js), [workspace_records.js](../highhxapp/frontend/workspace_records.js) |
| `/api/proj_tasks` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/project_changes` | [runtime.py](../highhxapp/runtime.py) | [workspace_developer.js](../highhxapp/frontend/workspace_developer.js) |
| `/api/project_launchpad` | [runtime.py](../highhxapp/runtime.py) | [workspace_developer.js](../highhxapp/frontend/workspace_developer.js) |
| `/api/projects` | [runtime.py](../highhxapp/runtime.py) | [plugins.js](../highhxapp/frontend/plugins.js), [project_workspace.js](../highhxapp/frontend/project_workspace.js) |
| `/api/props` | [runtime.py](../highhxapp/runtime.py) | [database_views.js](../highhxapp/frontend/database_views.js), [integrations.js](../highhxapp/frontend/integrations.js), [knowledge.js](../highhxapp/frontend/knowledge.js), [plugins.js](../highhxapp/frontend/plugins.js) |
| `/api/pulse` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/purge` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/quick` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js), [quick.html](../highhxapp/frontend/quick.html) |
| `/api/reminders_check` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/rename_folder` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/restore` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/reveal` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/reveal_root` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/run` | [runtime.py](../highhxapp/runtime.py) | [plugins.js](../highhxapp/frontend/plugins.js), [workspace_support.js](../highhxapp/frontend/workspace_support.js) |
| `/api/run_langs` | [runtime.py](../highhxapp/runtime.py) | [workspace_support.js](../highhxapp/frontend/workspace_support.js) |
| `/api/save` | [runtime.py](../highhxapp/runtime.py) | [database_views.js](../highhxapp/frontend/database_views.js), [integrations.js](../highhxapp/frontend/integrations.js), [notes.js](../highhxapp/frontend/notes.js), [plugins.js](../highhxapp/frontend/plugins.js), [source_editor.js](../highhxapp/frontend/source_editor.js), [split_notes.js](../highhxapp/frontend/split_notes.js) |
| `/api/say` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/schema` | [runtime.py](../highhxapp/runtime.py) | [database_views.js](../highhxapp/frontend/database_views.js) |
| `/api/search` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/search_check` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/search_rebuild` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/security_audit` | [runtime.py](../highhxapp/runtime.py) | [workspace_preferences.js](../highhxapp/frontend/workspace_preferences.js) |
| `/api/share` | [runtime.py](../highhxapp/runtime.py) | [database_views.js](../highhxapp/frontend/database_views.js), [notes.js](../highhxapp/frontend/notes.js) |
| `/api/share_inbox` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/sheet` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/sqlite_cancel` | [runtime.py](../highhxapp/runtime.py) | [sqlite_explorer.js](../highhxapp/frontend/sqlite_explorer.js) |
| `/api/sqlite_describe` | [runtime.py](../highhxapp/runtime.py) | [sqlite_explorer.js](../highhxapp/frontend/sqlite_explorer.js) |
| `/api/sqlite_files` | [runtime.py](../highhxapp/runtime.py) | [sqlite_explorer.js](../highhxapp/frontend/sqlite_explorer.js) |
| `/api/sqlite_mutations` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [sqlite_mutations.js](../highhxapp/frontend/sqlite_mutations.js) |
| `/api/sqlite_query` | [runtime.py](../highhxapp/runtime.py) | [sqlite_explorer.js](../highhxapp/frontend/sqlite_explorer.js) |
| `/api/sqlite_schema` | [runtime.py](../highhxapp/runtime.py) | [sqlite_explorer.js](../highhxapp/frontend/sqlite_explorer.js) |
| `/api/ssh_workspace` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [ssh_workspace.js](../highhxapp/frontend/ssh_workspace.js) |
| `/api/stat` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/storage` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/synced_block` | [runtime.py](../highhxapp/runtime.py) | [split_notes.js](../highhxapp/frontend/split_notes.js) |
| `/api/system_monitor` | [runtime.py](../highhxapp/runtime.py) | [system_workspace.js](../highhxapp/frontend/system_workspace.js) |
| `/api/task_done` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/term_` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/term_close` | [runtime.py](../highhxapp/runtime.py) | [docker_workspace.js](../highhxapp/frontend/docker_workspace.js), [ide.js](../highhxapp/frontend/ide.js), [ssh_workspace.js](../highhxapp/frontend/ssh_workspace.js), [workspace_developer.js](../highhxapp/frontend/workspace_developer.js) |
| `/api/term_in` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js), [workspace_developer.js](../highhxapp/frontend/workspace_developer.js) |
| `/api/term_open` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/term_out` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js), [workspace_developer.js](../highhxapp/frontend/workspace_developer.js) |
| `/api/term_resize` | [runtime.py](../highhxapp/runtime.py) | [ide.js](../highhxapp/frontend/ide.js) |
| `/api/tool_run` | [runtime.py](../highhxapp/runtime.py) | [utilities.js](../highhxapp/frontend/utilities.js) |
| `/api/tools_meta` | [runtime.py](../highhxapp/runtime.py) | [utilities.js](../highhxapp/frontend/utilities.js) |
| `/api/transfers` | [runtime.py](../highhxapp/runtime.py) | [transfers.js](../highhxapp/frontend/transfers.js) |
| `/api/trash` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/tree` | [runtime.py](../highhxapp/runtime.py) | [notes.js](../highhxapp/frontend/notes.js) |
| `/api/update_check` | [runtime.py](../highhxapp/runtime.py) | [workspace_platform.js](../highhxapp/frontend/workspace_platform.js) |
| `/api/update_install` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [workspace_platform.js](../highhxapp/frontend/workspace_platform.js) |
| `/api/update_rollback` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [workspace_platform.js](../highhxapp/frontend/workspace_platform.js) |
| `/api/update_state` | [runtime.py](../highhxapp/runtime.py) | [integrations.js](../highhxapp/frontend/integrations.js) |
| `/api/upload` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/usage_hit` | [runtime.py](../highhxapp/runtime.py) | [utilities.js](../highhxapp/frontend/utilities.js) |
| `/api/usage_info` | [runtime.py](../highhxapp/runtime.py) | [utilities.js](../highhxapp/frontend/utilities.js) |
| `/api/vault_profiles` | [runtime.py](../highhxapp/runtime.py), [security_events.py](../highhxapp/security_events.py) | [vault_workspace.js](../highhxapp/frontend/vault_workspace.js) |
| `/api/voices` | [runtime.py](../highhxapp/runtime.py) | [database_views.js](../highhxapp/frontend/database_views.js) |
| `/api/whatsnew` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/workbook_export` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/workbooks` | [runtime.py](../highhxapp/runtime.py) | [workbook_workspace.js](../highhxapp/frontend/workbook_workspace.js) |
| `/api/workspace_module` | [runtime.py](../highhxapp/runtime.py) | — |
| `/api/workspace_records` | [runtime.py](../highhxapp/runtime.py) | [workspace_professional.js](../highhxapp/frontend/workspace_professional.js), [workspace_records.js](../highhxapp/frontend/workspace_records.js) |

## Application source inventory

### Frontend

- [frontend/application_shell.js](../highhxapp/frontend/application_shell.js)
- [frontend/audio_studio.js](../highhxapp/frontend/audio_studio.js)
- [frontend/book_workspace.js](../highhxapp/frontend/book_workspace.js)
- [frontend/calculation_parser.js](../highhxapp/frontend/calculation_parser.js)
- [frontend/calculation_workspace.js](../highhxapp/frontend/calculation_workspace.js)
- [frontend/canvas_dialog.js](../highhxapp/frontend/canvas_dialog.js)
- [frontend/canvas_export.js](../highhxapp/frontend/canvas_export.js)
- [frontend/canvas_model.js](../highhxapp/frontend/canvas_model.js)
- [frontend/canvas_render.js](../highhxapp/frontend/canvas_render.js)
- [frontend/canvas_tools.js](../highhxapp/frontend/canvas_tools.js)
- [frontend/canvas_workspace.js](../highhxapp/frontend/canvas_workspace.js)
- [frontend/capture_editor.js](../highhxapp/frontend/capture_editor.js)
- [frontend/capture_export.js](../highhxapp/frontend/capture_export.js)
- [frontend/capture_recording.js](../highhxapp/frontend/capture_recording.js)
- [frontend/capture_studio.js](../highhxapp/frontend/capture_studio.js)
- [frontend/capture_workspace.js](../highhxapp/frontend/capture_workspace.js)
- [frontend/cleaner_workspace.js](../highhxapp/frontend/cleaner_workspace.js)
- [frontend/clipboard_shelf.js](../highhxapp/frontend/clipboard_shelf.js)
- [frontend/codemirror.js](../highhxapp/frontend/codemirror.js)
- [frontend/collaboration_client.css](../highhxapp/frontend/collaboration_client.css)
- [frontend/collaboration_client.html](../highhxapp/frontend/collaboration_client.html)
- [frontend/collaboration_client.js](../highhxapp/frontend/collaboration_client.js)
- [frontend/collaboration_entry.js](../highhxapp/frontend/collaboration_entry.js)
- [frontend/collaboration_workspace.js](../highhxapp/frontend/collaboration_workspace.js)
- [frontend/commercial_utilities.css](../highhxapp/frontend/commercial_utilities.css)
- [frontend/crm_editor.js](../highhxapp/frontend/crm_editor.js)
- [frontend/crm_workspace.js](../highhxapp/frontend/crm_workspace.js)
- [frontend/database_views.js](../highhxapp/frontend/database_views.js)
- [frontend/debug_workspace.js](../highhxapp/frontend/debug_workspace.js)
- [frontend/development_workspace.js](../highhxapp/frontend/development_workspace.js)
- [frontend/diagram_source.js](../highhxapp/frontend/diagram_source.js)
- [frontend/diagram_workspace.js](../highhxapp/frontend/diagram_workspace.js)
- [frontend/disk_workspace.js](../highhxapp/frontend/disk_workspace.js)
- [frontend/docker_workspace.js](../highhxapp/frontend/docker_workspace.js)
- [frontend/expansion.js](../highhxapp/frontend/expansion.js)
- [frontend/feature_catalog.json](../highhxapp/frontend/feature_catalog.json)
- [frontend/feature_registry.js](../highhxapp/frontend/feature_registry.js)
- [frontend/finance_editor.js](../highhxapp/frontend/finance_editor.js)
- [frontend/finance_workspace.js](../highhxapp/frontend/finance_workspace.js)
- [frontend/git_workspace.js](../highhxapp/frontend/git_workspace.js)
- [frontend/github_workspace.js](../highhxapp/frontend/github_workspace.js)
- [frontend/highh_components.js](../highhxapp/frontend/highh_components.js)
- [frontend/highh_shell.css](../highhxapp/frontend/highh_shell.css)
- [frontend/highh_theme.css](../highhxapp/frontend/highh_theme.css)
- [frontend/highh_theme.js](../highhxapp/frontend/highh_theme.js)
- [frontend/http_websocket.js](../highhxapp/frontend/http_websocket.js)
- [frontend/http_workspace.js](../highhxapp/frontend/http_workspace.js)
- [frontend/ide.js](../highhxapp/frontend/ide.js)
- [frontend/ide_palette.js](../highhxapp/frontend/ide_palette.js)
- [frontend/image_studio.js](../highhxapp/frontend/image_studio.js)
- [frontend/index-body.html](../highhxapp/frontend/index-body.html)
- [frontend/index-head.html](../highhxapp/frontend/index-head.html)
- [frontend/index-tail.html](../highhxapp/frontend/index-tail.html)
- [frontend/input_profiles.js](../highhxapp/frontend/input_profiles.js)
- [frontend/integrations.js](../highhxapp/frontend/integrations.js)
- [frontend/invoice_workspace.js](../highhxapp/frontend/invoice_workspace.js)
- [frontend/knowledge.js](../highhxapp/frontend/knowledge.js)
- [frontend/launcher.js](../highhxapp/frontend/launcher.js)
- [frontend/lazy_workspaces.js](../highhxapp/frontend/lazy_workspaces.js)
- [frontend/live_preview.js](../highhxapp/frontend/live_preview.js)
- [frontend/lsp_editor.js](../highhxapp/frontend/lsp_editor.js)
- [frontend/lsp_workspace.js](../highhxapp/frontend/lsp_workspace.js)
- [frontend/macro_engine.js](../highhxapp/frontend/macro_engine.js)
- [frontend/markdown.js](../highhxapp/frontend/markdown.js)
- [frontend/marketplace.js](../highhxapp/frontend/marketplace.js)
- [frontend/math_markup.js](../highhxapp/frontend/math_markup.js)
- [frontend/menu_manager.js](../highhxapp/frontend/menu_manager.js)
- [frontend/mobile.webmanifest](../highhxapp/frontend/mobile.webmanifest)
- [frontend/mobile_client.css](../highhxapp/frontend/mobile_client.css)
- [frontend/mobile_client.html](../highhxapp/frontend/mobile_client.html)
- [frontend/mobile_client.js](../highhxapp/frontend/mobile_client.js)
- [frontend/mobile_sw.js](../highhxapp/frontend/mobile_sw.js)
- [frontend/network_activity.js](../highhxapp/frontend/network_activity.js)
- [frontend/network_databases.js](../highhxapp/frontend/network_databases.js)
- [frontend/note_collections.js](../highhxapp/frontend/note_collections.js)
- [frontend/note_references.js](../highhxapp/frontend/note_references.js)
- [frontend/note_review.js](../highhxapp/frontend/note_review.js)
- [frontend/note_tabs.js](../highhxapp/frontend/note_tabs.js)
- [frontend/notebook_workspace.js](../highhxapp/frontend/notebook_workspace.js)
- [frontend/notes.js](../highhxapp/frontend/notes.js)
- [frontend/organizer.js](../highhxapp/frontend/organizer.js)
- [frontend/package_extensions.js](../highhxapp/frontend/package_extensions.js)
- [frontend/plugins.js](../highhxapp/frontend/plugins.js)
- [frontend/productivity_lists.js](../highhxapp/frontend/productivity_lists.js)
- [frontend/productivity_time.js](../highhxapp/frontend/productivity_time.js)
- [frontend/productivity_workspace.js](../highhxapp/frontend/productivity_workspace.js)
- [frontend/project_editor.js](../highhxapp/frontend/project_editor.js)
- [frontend/project_views.js](../highhxapp/frontend/project_views.js)
- [frontend/project_workspace.js](../highhxapp/frontend/project_workspace.js)
- [frontend/quick.html](../highhxapp/frontend/quick.html)
- [frontend/record_views_extra.js](../highhxapp/frontend/record_views_extra.js)
- [frontend/sheet_charts.js](../highhxapp/frontend/sheet_charts.js)
- [frontend/sheet_grid.js](../highhxapp/frontend/sheet_grid.js)
- [frontend/sheet_viewer.js](../highhxapp/frontend/sheet_viewer.js)
- [frontend/source_editor.js](../highhxapp/frontend/source_editor.js)
- [frontend/split_notes.js](../highhxapp/frontend/split_notes.js)
- [frontend/sqlite_explorer.js](../highhxapp/frontend/sqlite_explorer.js)
- [frontend/sqlite_mutations.js](../highhxapp/frontend/sqlite_mutations.js)
- [frontend/ssh_workspace.js](../highhxapp/frontend/ssh_workspace.js)
- [frontend/studio_aac.js](../highhxapp/frontend/studio_aac.js)
- [frontend/sync_workspace.js](../highhxapp/frontend/sync_workspace.js)
- [frontend/system_workspace.js](../highhxapp/frontend/system_workspace.js)
- [frontend/transfers.js](../highhxapp/frontend/transfers.js)
- [frontend/utilities.js](../highhxapp/frontend/utilities.js)
- [frontend/vault_workspace.js](../highhxapp/frontend/vault_workspace.js)
- [frontend/workbook_workspace.js](../highhxapp/frontend/workbook_workspace.js)
- [frontend/workspace.css](../highhxapp/frontend/workspace.css)
- [frontend/workspace_developer.js](../highhxapp/frontend/workspace_developer.js)
- [frontend/workspace_platform.js](../highhxapp/frontend/workspace_platform.js)
- [frontend/workspace_preferences.js](../highhxapp/frontend/workspace_preferences.js)
- [frontend/workspace_professional.js](../highhxapp/frontend/workspace_professional.js)
- [frontend/workspace_records.js](../highhxapp/frontend/workspace_records.js)
- [frontend/workspace_support.js](../highhxapp/frontend/workspace_support.js)

### Python

- [__init__.py](../highhxapp/__init__.py)
- [application_lifecycle.py](../highhxapp/application_lifecycle.py)
- [background_jobs.py](../highhxapp/background_jobs.py)
- [book_docx.py](../highhxapp/book_docx.py)
- [book_markup.py](../highhxapp/book_markup.py)
- [book_publish.py](../highhxapp/book_publish.py)
- [book_store.py](../highhxapp/book_store.py)
- [canvas_store.py](../highhxapp/canvas_store.py)
- [cleaner.py](../highhxapp/cleaner.py)
- [cleaner_apps.py](../highhxapp/cleaner_apps.py)
- [clipboard_sync.py](../highhxapp/clipboard_sync.py)
- [code_runner.py](../highhxapp/code_runner.py)
- [collaboration_crdt.py](../highhxapp/collaboration_crdt.py)
- [collaboration_http.py](../highhxapp/collaboration_http.py)
- [collaboration_store.py](../highhxapp/collaboration_store.py)
- [conversion.py](../highhxapp/conversion.py)
- [credentials.py](../highhxapp/credentials.py)
- [crm_store.py](../highhxapp/crm_store.py)
- [debug_adapter.py](../highhxapp/debug_adapter.py)
- [debug_workspace.py](../highhxapp/debug_workspace.py)
- [desktop_platform.py](../highhxapp/desktop_platform.py)
- [development_jobs.py](../highhxapp/development_jobs.py)
- [development_project.py](../highhxapp/development_project.py)
- [diagram_service.py](../highhxapp/diagram_service.py)
- [disk_inventory.py](../highhxapp/disk_inventory.py)
- [docker_workspace.py](../highhxapp/docker_workspace.py)
- [file_tools.py](../highhxapp/file_tools.py)
- [finance_store.py](../highhxapp/finance_store.py)
- [framed_protocol.py](../highhxapp/framed_protocol.py)
- [git_workspace.py](../highhxapp/git_workspace.py)
- [github_workspace.py](../highhxapp/github_workspace.py)
- [http_collections.py](../highhxapp/http_collections.py)
- [http_transport.py](../highhxapp/http_transport.py)
- [http_workspace.py](../highhxapp/http_workspace.py)
- [integration_secrets.py](../highhxapp/integration_secrets.py)
- [invoice_schema.py](../highhxapp/invoice_schema.py)
- [invoice_store.py](../highhxapp/invoice_store.py)
- [launcher.py](../highhxapp/launcher.py)
- [local_database.py](../highhxapp/local_database.py)
- [local_reminders.py](../highhxapp/local_reminders.py)
- [local_sync.py](../highhxapp/local_sync.py)
- [lsp_language.py](../highhxapp/lsp_language.py)
- [lsp_session.py](../highhxapp/lsp_session.py)
- [lsp_workspace.py](../highhxapp/lsp_workspace.py)
- [mac_capture.py](../highhxapp/mac_capture.py)
- [macro_actions.py](../highhxapp/macro_actions.py)
- [markdown_metadata.py](../highhxapp/markdown_metadata.py)
- [mobile_workspace.py](../highhxapp/mobile_workspace.py)
- [mock_workspace.py](../highhxapp/mock_workspace.py)
- [native_share_build.py](../highhxapp/native_share_build.py)
- [network_activity.py](../highhxapp/network_activity.py)
- [network_databases.py](../highhxapp/network_databases.py)
- [note_link_updates.py](../highhxapp/note_link_updates.py)
- [note_repository.py](../highhxapp/note_repository.py)
- [notebook_kernel.py](../highhxapp/notebook_kernel.py)
- [notebook_store.py](../highhxapp/notebook_store.py)
- [notebook_workspace.py](../highhxapp/notebook_workspace.py)
- [organizer.py](../highhxapp/organizer.py)
- [owner_api.py](../highhxapp/owner_api.py)
- [owner_sessions.py](../highhxapp/owner_sessions.py)
- [package_contract.py](../highhxapp/package_contract.py)
- [package_registry.py](../highhxapp/package_registry.py)
- [package_signing.py](../highhxapp/package_signing.py)
- [periodic_notes.py](../highhxapp/periodic_notes.py)
- [port_inventory.py](../highhxapp/port_inventory.py)
- [portable_vault.py](../highhxapp/portable_vault.py)
- [productivity_store.py](../highhxapp/productivity_store.py)
- [professional_services.py](../highhxapp/professional_services.py)
- [project_changes.py](../highhxapp/project_changes.py)
- [project_launchpad.py](../highhxapp/project_launchpad.py)
- [project_preview.py](../highhxapp/project_preview.py)
- [project_schedule.py](../highhxapp/project_schedule.py)
- [project_store.py](../highhxapp/project_store.py)
- [project_unified_patch.py](../highhxapp/project_unified_patch.py)
- [python_development.py](../highhxapp/python_development.py)
- [release_update.py](../highhxapp/release_update.py)
- [resources.py](../highhxapp/resources.py)
- [runtime.py](../highhxapp/runtime.py)
- [search.py](../highhxapp/search.py)
- [security_events.py](../highhxapp/security_events.py)
- [share_inbox.py](../highhxapp/share_inbox.py)
- [sheet_formula.py](../highhxapp/sheet_formula.py)
- [spreadsheet_reader.py](../highhxapp/spreadsheet_reader.py)
- [sqlite_backup.py](../highhxapp/sqlite_backup.py)
- [sqlite_explorer.py](../highhxapp/sqlite_explorer.py)
- [sqlite_mutations.py](../highhxapp/sqlite_mutations.py)
- [ssh_remote.py](../highhxapp/ssh_remote.py)
- [ssh_workspace.py](../highhxapp/ssh_workspace.py)
- [storage.py](../highhxapp/storage.py)
- [sync_git.py](../highhxapp/sync_git.py)
- [sync_peer.py](../highhxapp/sync_peer.py)
- [sync_transport.py](../highhxapp/sync_transport.py)
- [synced_blocks.py](../highhxapp/synced_blocks.py)
- [system_monitor.py](../highhxapp/system_monitor.py)
- [text_extraction.py](../highhxapp/text_extraction.py)
- [transfers.py](../highhxapp/transfers.py)
- [vault_backup.py](../highhxapp/vault_backup.py)
- [vault_profiles.py](../highhxapp/vault_profiles.py)
- [vault_watcher.py](../highhxapp/vault_watcher.py)
- [workbook_store.py](../highhxapp/workbook_store.py)
- [workbook_xlsx.py](../highhxapp/workbook_xlsx.py)
- [workspace_records.py](../highhxapp/workspace_records.py)

### Native

- [native/NetworkFilter.swift](../highhxapp/native/NetworkFilter.swift)
- [native/main.swift](../highhxapp/native/main.swift)
- [native/share.swift](../highhxapp/native/share.swift)
- [native/speech.swift](../highhxapp/native/speech.swift)
- [native/speech_stub.swift](../highhxapp/native/speech_stub.swift)
- [native/system.swift](../highhxapp/native/system.swift)
