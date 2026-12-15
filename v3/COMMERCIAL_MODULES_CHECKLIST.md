# Commercial modules checklist

Each row is an acceptance requirement. EXISTING means a source implementation was identified. IMPLEMENTED indicates new work. Both require separate verification. PARTIAL still needs implementation. MISSING means no qualifying end-to-end path identified. BLOCKED identifies an external prerequisite. A reference in Counted under shares the indicated requirement's master count. A dash contributes one new requirement. A module remains open until all its rows qualify.

## Implementation and verification

All 21 modules have recorded source coverage. Module 16 has two deployment dependencies. NET-022 and NET-023 count as source implementations only. Neither is deployed or verified. No module has undergone full end-to-end acceptance. [Operating boundaries and prerequisites](docs/COMMERCIAL_UTILITIES.md) describe permissions, platform restrictions and test limits.

Of 515 commercial requirements, 515 have recorded implementations. Focused checks verified a working path for 75. Another 440 await verification, including 2 awaiting signed deployment. Count each evidence ID once, excluding these limited fixture, component or guard checks pending broader exercise — WIN-020 MON-003 MON-006 MON-012 MON-015 XFER-019 XFER-025 TASK-023 LAUNCH-009 INPUT-009 SHOT-025 NET-010 NET-011 NET-012 NET-013 NET-014 NET-015 NET-017.

The registry now links all 515 rows to existing tools. The eight utility categories share the existing workspace directory. A focused browser check exercised pinning, network rule order and saved panel width. Universal host and provider binaries linked for arm64 and x86_64. The unsigned build has activation disabled. Build and navigation checks do not count as additional requirement acceptance.

The following checks cover specific paths. A passing path does not establish all platform variants or the rest of a module.

| Evidence | Checked requirements and observations |
| --- | --- |
| tests/test_launcher.py | LAUNCH-007 clipboard query, LAUNCH-009 stale file refusal, CMD-014 favorites, INPUT-009 profile persistence, MACRO-003, MACRO-006, MACRO-008 and MACRO-017 approved conditional script returned 42 |
| tests/test_organization.py | ORG-004, ORG-005, ORG-014, ORG-017, ORG-018, ORG-020 and ORG-021 rename, chained movement, history, undo and collision refusal |
| tests/test_private_shelf.py | CLIP-019 encrypted text merge and incorrect passphrase rejection |
| tests/test_commercial_views.py | WIN-020 browser capability boundary, IMG-007 and IMG-031 layer addition and undo, launch smoke checks for expansion, transfers and network activity |
| tests/test_commercial_boundaries.py | DISK-005 byte grouping, MON-003, MON-006, MON-012 and MON-015 fixture parsing, TASK-007, TASK-009, TASK-010 recurrence and checklist reset, TASK-023 stale update rollback, XFER-019 credential separation with a test double, XFER-025 changed source and remote version refusal |
| tests/test_commercial_integration.py | TASK-001, TASK-003, TASK-017 and TASK-018 dated inbox capture, IMG-028 and IMG-035 decoded monochrome PNG, MD-013 rendered Mermaid SVG, FOCUS-011 saved profile, AUDIO-021 WAV structure, owner route refusals. AUDIO-023 encoded and independently decoded 48 ADTS frames, recovering 440 cycles and a 0.5001 peak from a one-second 440 Hz tone. |
| Isolated encoding and calculation checks | AUDIO-022 synthetic WAV to MP3, MD-024 generated DOCX, CALC-001, CALC-008, CALC-009, CALC-010, CALC-016 and CALC-024 deterministic examples |
| tests/test_cleaner.py | CLN-021 cancellation, restart and stale schedule handling |
| tests/test_commercial_utilities.py | DISK-001 real scan and chart rendering |
| Isolated GIF encoder | SHOT-025 decoded three frames. Live recording remains pending. |
| tests/SocketPolicyCheck.swift | NET-010, NET-011, NET-012, NET-013, NET-014, NET-015, NET-017 Swift policy matching only. No live traffic tested. |
| tests/test_commercial_integration.py · saved templates | TEXT-003, TEXT-010, TEXT-011, TEXT-016, TEXT-018 saved collections, template export and palette lookup |
| tests/test_commercial_integration.py · calculations | CALC-002, CALC-003, CALC-004, CALC-005, CALC-006, CALC-007, CALC-011, CALC-012, CALC-013, CALC-014, CALC-015, CALC-017, CALC-018, CALC-019, CALC-020, CALC-021, CALC-023, CALC-024 and CALC-025 live results, saved document, history and downloaded report with offline rate information |
| tests/test_commercial_integration.py · rendered document | MD-001, MD-003, MD-004, MD-008, MD-009, MD-010, MD-011, MD-012, MD-013, MD-020, MD-021, MD-023 and MD-027 split preview and downloaded HTML with rendered diagram, table, highlighted code, MathML, styling and reading time |

## 01 — System Cleaner and App Uninstaller

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| CLN-001 | System storage analysis | IMPLEMENTED | — | Storage tab · volume capacity and usage, cancellable home or mounted volume scans |
| CLN-002 | Application cache analysis | EXISTING | — | disk_inventory.py |
| CLN-003 | Application cache cleanup | IMPLEMENTED | — | cleaner.py and cleaner_workspace.js · paginated review, identity checks, 24-hour minimum for temporary files |
| CLN-004 | Temporary file cleanup | IMPLEMENTED | — | cleaner.py and cleaner_workspace.js · paginated review, identity checks, 24-hour minimum for temporary files |
| CLN-005 | Application log analysis | EXISTING | — | disk_inventory.py |
| CLN-006 | Application log cleanup | IMPLEMENTED | — | cleaner.py and cleaner_workspace.js · paginated review, identity checks, 24-hour minimum for temporary files |
| CLN-007 | Browser cache analysis | EXISTING | — | disk_inventory.py |
| CLN-008 | Browser cache cleanup | IMPLEMENTED | — | cleaner.py and cleaner_workspace.js · paginated review, identity checks, 24-hour minimum for temporary files |
| CLN-009 | Large file finder | EXISTING | UTIL-001 | disk_inventory.py |
| CLN-010 | Old file finder | EXISTING | UTIL-001 | disk_inventory.py |
| CLN-011 | Duplicate file finder | EXISTING | UTIL-001 | disk_inventory.py |
| CLN-012 | Application uninstaller | IMPLEMENTED | — | Uninstall tab · eligible non-system bundles, running check, Trash. Live move unverified. |
| CLN-013 | Application leftover detection | IMPLEMENTED | — | Exact bundle ID and name matches under user Library with Finder review and cache or log scanning |
| CLN-014 | Downloads cleanup | IMPLEMENTED | — | cleaner.py and cleaner_workspace.js · paginated review, identity checks, 24-hour minimum for temporary files |
| CLN-015 | Trash management | IMPLEMENTED | — | Cleaner.restore and Trash & schedules · exclusive restore, Finder fallback. Native success path unverified. |
| CLN-016 | Startup application management | IMPLEMENTED | — | Startup & login · add and remove conventional System Events login items, System Settings for managed helpers. Automation approval required. |
| CLN-017 | Login item management | IMPLEMENTED | — | Startup & login · add and remove conventional System Events login items, System Settings for managed helpers. Automation approval required. |
| CLN-018 | Background process management | IMPLEMENTED | — | Running apps and Background tools · NSRunningApplication quit and identity-checked SIGTERM for eligible own tools. Live verification blocked by empty NSWorkspace and sandbox denial of /bin/ps. |
| CLN-019 | Storage optimization recommendations | EXISTING | — | disk_inventory.py |
| CLN-020 | Cleanup history | EXISTING | — | disk_inventory.py |
| CLN-021 | Scheduled cleanup | IMPLEMENTED | — | Cleaner.run_due · approved one-time schedule, durable cancellation, next launch catch-up |
| CLN-022 | File exclusions | EXISTING | — | disk_inventory.py |
| CLN-023 | Cleanup preview | EXISTING | — | disk_inventory.py |
| CLN-024 | Estimated recoverable space | EXISTING | — | disk_inventory.py |
| CLN-025 | Safe move to Trash | EXISTING | — | disk_inventory.py |
| CLN-026 | File recovery | IMPLEMENTED | — | Cleaner.restore and Trash & schedules · exclusive restore, Finder fallback. Native success path unverified. |
| CLN-027 | Require explicit authorization for personal files | EXISTING | — | disk_inventory.py |
| CLN-028 | Protect system files | EXISTING | — | disk_inventory.py |

## 02 — Screenshot and Screen Recording Studio

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| SHOT-001 | Fullscreen screenshot | EXISTING | CAPTURE-010 | capture_workspace.js |
| SHOT-002 | Window screenshot | EXISTING | CAPTURE-011 | capture_workspace.js |
| SHOT-003 | Region screenshot | EXISTING | CAPTURE-012 | capture_workspace.js |
| SHOT-004 | Scrolling screenshot on supported surfaces | IMPLEMENTED | — | CaptureStudio.append · manual scrolling with overlap detection on static pages |
| SHOT-005 | Delayed screenshot | EXISTING | UTIL-004 | capture_workspace.js |
| SHOT-006 | Screenshot history | IMPLEMENTED | — | CaptureStudio · opt-in IndexedDB history and transient preview |
| SHOT-007 | Floating screenshot preview | IMPLEMENTED | — | CaptureStudio · opt-in IndexedDB history and transient preview |
| SHOT-008 | Image annotation | EXISTING | — | capture_workspace.js |
| SHOT-009 | Arrow | EXISTING | CAPTURE-014 | capture_workspace.js |
| SHOT-010 | Rectangle | EXISTING | CAPTURE-015 | capture_workspace.js |
| SHOT-011 | Circle | EXISTING | CAPTURE-016 | capture_workspace.js |
| SHOT-012 | Highlight | EXISTING | CAPTURE-018 | capture_workspace.js |
| SHOT-013 | Text | EXISTING | CAPTURE-017 | capture_workspace.js |
| SHOT-014 | Blur | EXISTING | CAPTURE-019 | capture_workspace.js |
| SHOT-015 | Pixelation | EXISTING | CAPTURE-020 | capture_workspace.js |
| SHOT-016 | Redaction | EXISTING | CAPTURE-021 | capture_workspace.js |
| SHOT-017 | Screenshot OCR | IMPLEMENTED | — | mac_capture.recognize_image · Vision execution blocked in sandbox, OCR output unverified |
| SHOT-018 | Screenshot pinning | IMPLEMENTED | — | Edited PNG via NSPanel and NSSharingServicePicker, browser pin and Web Share when supported |
| SHOT-019 | Screen recording | EXISTING | CAPTURE-001 | capture_workspace.js |
| SHOT-020 | Window recording | EXISTING | CAPTURE-002 | capture_workspace.js |
| SHOT-021 | Region recording | EXISTING | CAPTURE-003 | capture_workspace.js |
| SHOT-022 | Microphone recording | EXISTING | CAPTURE-004 | capture_workspace.js |
| SHOT-023 | System audio recording | EXISTING | CAPTURE-005 | Verified local screencapture help lists -A for system audio. Browser uses shared audio tracks when provided. Permission-dependent audio output unverified. |
| SHOT-024 | Webcam overlay | IMPLEMENTED | — | ScreenRecording compositing for browser display, window and region captures. Camera access requires consent. |
| SHOT-025 | GIF recording | IMPLEMENTED | — | Record silent GIF directly at 10 fps up to 20 s or export a range. GIF89a decoder checked with three frames. |
| SHOT-026 | Video trimming | IMPLEMENTED | — | Capture export toolbar · GIF89a clip encoding and real-time trimmed video export from recordings |
| SHOT-027 | Recording quality control | EXISTING | — | capture_workspace.js |
| SHOT-028 | Custom screenshot shortcuts | IMPLEMENTED | — | Configurable in-app screenshot key, retained capture mode |
| SHOT-029 | Copy to clipboard | EXISTING | CAPTURE-024 | capture_workspace.js |
| SHOT-030 | Local image export | EXISTING | CAPTURE-025 | capture_workspace.js |
| SHOT-031 | Local recording export | EXISTING | CAPTURE-009 | capture_workspace.js |
| SHOT-032 | Optional sharing | IMPLEMENTED | — | Edited PNG via NSPanel and NSSharingServicePicker, browser pin and Web Share when supported |

## 03 — Universal Launcher

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| LAUNCH-001 | System-wide app search | IMPLEMENTED | — | launcher.py and palette · Spotlight app, file, folder and content queries with expiring result identity checks |
| LAUNCH-002 | File search | IMPLEMENTED | — | launcher.py and palette · Spotlight app, file, folder and content queries with expiring result identity checks |
| LAUNCH-003 | Folder search | IMPLEMENTED | — | launcher.py and palette · Spotlight app, file, folder and content queries with expiring result identity checks |
| LAUNCH-004 | Document content search | IMPLEMENTED | — | launcher.py and palette · Spotlight app, file, folder and content queries with expiring result identity checks |
| LAUNCH-005 | Browser bookmark search | IMPLEMENTED | — | LauncherActions.local · imported browser HTML and retained clipboard shelf |
| LAUNCH-006 | Quick calculations | EXISTING | — | application_shell.js |
| LAUNCH-007 | Clipboard search | IMPLEMENTED | — | LauncherActions.local · imported browser HTML and retained clipboard shelf |
| LAUNCH-008 | Application launching | EXISTING | — | application_shell.js |
| LAUNCH-009 | File actions | IMPLEMENTED | — | launcher.py and palette · Spotlight app, file, folder and content queries with expiring result identity checks |
| LAUNCH-010 | Custom search providers | IMPLEMENTED | — | Commands & bookmarks · keyword provider, ordered actions, confirmed script execution through /api/run |
| LAUNCH-011 | Custom commands | IMPLEMENTED | — | Commands & bookmarks · keyword provider, ordered actions, confirmed script execution through /api/run |
| LAUNCH-012 | Workflow creation | IMPLEMENTED | — | Commands & bookmarks · keyword provider, ordered actions, confirmed script execution through /api/run |
| LAUNCH-013 | Script execution | IMPLEMENTED | — | Commands & bookmarks · keyword provider, ordered actions, confirmed script execution through /api/run |
| LAUNCH-014 | Search aliases | EXISTING | — | application_shell.js |
| LAUNCH-015 | Recent items | EXISTING | — | application_shell.js |
| LAUNCH-016 | Frequently used actions | EXISTING | — | application_shell.js |
| LAUNCH-017 | Global launcher shortcut | IMPLEMENTED | — | Native Carbon shortcut and floating launcher using the shared web view. Live hotkey needs a desktop session. |
| LAUNCH-018 | Keyboard navigation | EXISTING | — | application_shell.js |
| LAUNCH-019 | Result previews | IMPLEMENTED | — | Palette selection preview and file actions |
| LAUNCH-020 | Quick actions without opening main window | IMPLEMENTED | — | Native Carbon shortcut and floating launcher using the shared web view. Live hotkey needs a desktop session. |

## 04 — Universal Command Center

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| CMD-001 | Global command palette | IMPLEMENTED | — | Shared LauncherActions command and file routes, native palette hotkey, URL workflow steps |
| CMD-002 | System-wide command invocation | IMPLEMENTED | — | Shared LauncherActions command and file routes, native palette hotkey, URL workflow steps |
| CMD-003 | Application commands | EXISTING | — | application_shell.js |
| CMD-004 | Custom commands | IMPLEMENTED | LAUNCH-011 | Shared LauncherActions command and file routes, native palette hotkey, URL workflow steps |
| CMD-005 | Extension commands | IMPLEMENTED | — | PackageExtensions invocation for palette, menu and context-eligible editor commands |
| CMD-006 | Quick links | IMPLEMENTED | — | Shared LauncherActions command and file routes, native palette hotkey, URL workflow steps |
| CMD-007 | Floating notes | IMPLEMENTED | — | Quick note command reuses native QuickPanel |
| CMD-008 | Quick calculations | EXISTING | LAUNCH-006 | application_shell.js |
| CMD-009 | System controls | IMPLEMENTED | — | Allowlisted macOS volume actions, HIGHHXAPP window commands and confirmed clipboard transformations |
| CMD-010 | Window commands | IMPLEMENTED | — | Allowlisted macOS volume actions, HIGHHXAPP window commands and confirmed clipboard transformations |
| CMD-011 | Clipboard commands | IMPLEMENTED | — | Allowlisted macOS volume actions, HIGHHXAPP window commands and confirmed clipboard transformations |
| CMD-012 | File management commands | IMPLEMENTED | LAUNCH-009 | Shared LauncherActions command and file routes, native palette hotkey, URL workflow steps |
| CMD-013 | Command aliases | EXISTING | LAUNCH-014 | application_shell.js |
| CMD-014 | Command favorites | EXISTING | — | application_shell.js |
| CMD-015 | Command history | IMPLEMENTED | — | Palette History · last 80 command identifiers and timestamps, clear in settings |
| CMD-016 | Custom command shortcuts | EXISTING | — | application_shell.js |
| CMD-017 | Extension API integration | IMPLEMENTED | — | PackageExtensions invocation for palette, menu and context-eligible editor commands |
| CMD-018 | Context-aware actions | IMPLEMENTED | — | PackageExtensions invocation for palette, menu and context-eligible editor commands |
| CMD-019 | Unified launcher and command palette | EXISTING | — | application_shell.js |

## 05 — Gesture and Input Customization

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| INPUT-001 | Trackpad gestures | IMPLEMENTED | — | InputBindings in native/system.swift · AppKit swipe, pinch, rotation, auxiliary mouse buttons and modified digit sequences. Live delivery needs macOS desktop. |
| INPUT-002 | Mouse button mapping | IMPLEMENTED | — | InputBindings in native/system.swift · AppKit swipe, pinch, rotation, auxiliary mouse buttons and modified digit sequences. Live delivery needs macOS desktop. |
| INPUT-003 | Keyboard shortcut customization | IMPLEMENTED | CMD-016 | InputBindings in native/system.swift · AppKit swipe, pinch, rotation, auxiliary mouse buttons and modified digit sequences. Live delivery needs macOS desktop. |
| INPUT-004 | App-specific gestures | IMPLEMENTED | — | InputBindings in native/system.swift · AppKit swipe, pinch, rotation, auxiliary mouse buttons and modified digit sequences. Live delivery needs macOS desktop. |
| INPUT-005 | Global gestures | IMPLEMENTED | — | InputBindings in native/system.swift · AppKit swipe, pinch, rotation, auxiliary mouse buttons and modified digit sequences. Live delivery needs macOS desktop. |
| INPUT-006 | Multi-action gestures | IMPLEMENTED | — | InputProfiles · conditional action chains, AX placement and confirmed launcher workflows including scripts. |
| INPUT-007 | Window snapping gestures | IMPLEMENTED | — | InputProfiles · conditional action chains, AX placement and confirmed launcher workflows including scripts. |
| INPUT-008 | Shortcut sequences | IMPLEMENTED | — | InputBindings in native/system.swift · AppKit swipe, pinch, rotation, auxiliary mouse buttons and modified digit sequences. Live delivery needs macOS desktop. |
| INPUT-009 | Gesture profiles | IMPLEMENTED | — | Gestures and shortcuts · local profiles, validated JSON exchange, opt-in monitors, permission control, immediate stop. |
| INPUT-010 | Profile import | IMPLEMENTED | — | Gestures and shortcuts · local profiles, validated JSON exchange, opt-in monitors, permission control, immediate stop. |
| INPUT-011 | Profile export | IMPLEMENTED | — | Gestures and shortcuts · local profiles, validated JSON exchange, opt-in monitors, permission control, immediate stop. |
| INPUT-012 | Conditional gesture actions | IMPLEMENTED | — | InputProfiles · conditional action chains, AX placement and confirmed launcher workflows including scripts. |
| INPUT-013 | Trigger scripts | IMPLEMENTED | — | InputProfiles · conditional action chains, AX placement and confirmed launcher workflows including scripts. |
| INPUT-014 | Trigger workflows | IMPLEMENTED | — | InputProfiles · conditional action chains, AX placement and confirmed launcher workflows including scripts. |
| INPUT-015 | Native gesture events | IMPLEMENTED | — | InputBindings in native/system.swift · AppKit swipe, pinch, rotation, auxiliary mouse buttons and modified digit sequences. Live delivery needs macOS desktop. |
| INPUT-016 | Gesture permission management | IMPLEMENTED | — | Gestures and shortcuts · local profiles, validated JSON exchange, opt-in monitors, permission control, immediate stop. |
| INPUT-017 | Disable custom gestures | IMPLEMENTED | — | Gestures and shortcuts · local profiles, validated JSON exchange, opt-in monitors, permission control, immediate stop. |

## 06 — Keyboard Macros and Automation

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| MACRO-001 | Macro creation | IMPLEMENTED | — | LauncherActions visual editor and MacroEngine · grouped workflows, step conditions, variables, bounded repeats and templates |
| MACRO-002 | Record macro | IMPLEMENTED | — | Explicit tool recording and native foreground Command C, V, Z, S, A, F, N shortcuts only. No ordinary typing stored. |
| MACRO-003 | Play macro | IMPLEMENTED | — | LauncherActions visual editor and MacroEngine · grouped workflows, step conditions, variables, bounded repeats and templates |
| MACRO-004 | Visual automation editor | IMPLEMENTED | — | LauncherActions visual editor and MacroEngine · grouped workflows, step conditions, variables, bounded repeats and templates |
| MACRO-005 | Sequential actions | IMPLEMENTED | — | LauncherActions visual editor and MacroEngine · grouped workflows, step conditions, variables, bounded repeats and templates |
| MACRO-006 | Conditional actions | IMPLEMENTED | — | LauncherActions visual editor and MacroEngine · grouped workflows, step conditions, variables, bounded repeats and templates |
| MACRO-007 | Loops | IMPLEMENTED | — | LauncherActions visual editor and MacroEngine · grouped workflows, step conditions, variables, bounded repeats and templates |
| MACRO-008 | Variables | IMPLEMENTED | — | LauncherActions visual editor and MacroEngine · grouped workflows, step conditions, variables, bounded repeats and templates |
| MACRO-009 | Launch application | IMPLEMENTED | — | Desktop app dispatch, allowlisted native key actions, verified target mouse clicks, exclusive file copy, clipboard writes and stoppable DevelopmentJob scripts |
| MACRO-010 | Keyboard actions | IMPLEMENTED | — | Desktop app dispatch, allowlisted native key actions, verified target mouse clicks, exclusive file copy, clipboard writes and stoppable DevelopmentJob scripts |
| MACRO-011 | Mouse actions | IMPLEMENTED | — | Desktop app dispatch, allowlisted native key actions, verified target mouse clicks, exclusive file copy, clipboard writes and stoppable DevelopmentJob scripts |
| MACRO-012 | File operations | IMPLEMENTED | — | Desktop app dispatch, allowlisted native key actions, verified target mouse clicks, exclusive file copy, clipboard writes and stoppable DevelopmentJob scripts |
| MACRO-013 | Clipboard operations | IMPLEMENTED | — | Desktop app dispatch, allowlisted native key actions, verified target mouse clicks, exclusive file copy, clipboard writes and stoppable DevelopmentJob scripts |
| MACRO-014 | Scheduled execution | IMPLEMENTED | — | MacroEngine.arm · one-time schedules, NSWorkspace app activation, file change polling. Requires open app and confirmation. |
| MACRO-015 | App triggers | IMPLEMENTED | — | MacroEngine.arm · one-time schedules, NSWorkspace app activation, file change polling. Requires open app and confirmation. |
| MACRO-016 | File triggers | IMPLEMENTED | — | MacroEngine.arm · one-time schedules, NSWorkspace app activation, file change polling. Requires open app and confirmation. |
| MACRO-017 | Custom scripts | IMPLEMENTED | — | Desktop app dispatch, allowlisted native key actions, verified target mouse clicks, exclusive file copy, clipboard writes and stoppable DevelopmentJob scripts |
| MACRO-018 | Macro groups | IMPLEMENTED | — | LauncherActions visual editor and MacroEngine · grouped workflows, step conditions, variables, bounded repeats and templates |
| MACRO-019 | Macro templates | IMPLEMENTED | — | LauncherActions visual editor and MacroEngine · grouped workflows, step conditions, variables, bounded repeats and templates |
| MACRO-020 | Execution history | IMPLEMENTED | — | Local run log, retry limits, visible Stop and Escape, explicit approval before playback |
| MACRO-021 | Error handling | IMPLEMENTED | — | Local run log, retry limits, visible Stop and Escape, explicit approval before playback |
| MACRO-022 | Retry failed actions | IMPLEMENTED | — | Local run log, retry limits, visible Stop and Escape, explicit approval before playback |
| MACRO-023 | Emergency stop | IMPLEMENTED | — | Local run log, retry limits, visible Stop and Escape, explicit approval before playback |
| MACRO-024 | Authorize sensitive actions | IMPLEMENTED | — | Local run log, retry limits, visible Stop and Escape, explicit approval before playback |
| MACRO-025 | Authorize destructive actions | IMPLEMENTED | — | Local run log, retry limits, visible Stop and Escape, explicit approval before playback |

## 07 — Automatic File Organizer

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| ORG-001 | Folder monitoring | IMPLEMENTED | — | Organizer schedules · one-minute polling, hourly and daily checks, stop control |
| ORG-002 | File classification | IMPLEMENTED | — | Organizer.plan and execute · type categories, templates, exclusive rename, copy, Finder tags, ZIP |
| ORG-003 | Naming rules | IMPLEMENTED | — | Organizer.plan and execute · type categories, templates, exclusive rename, copy, Finder tags, ZIP |
| ORG-004 | Automatic rename | IMPLEMENTED | — | Organizer.plan and execute · type categories, templates, exclusive rename, copy, Finder tags, ZIP |
| ORG-005 | Move files | IMPLEMENTED | — | Organizer.plan and execute · type categories, templates, exclusive rename, copy, Finder tags, ZIP |
| ORG-006 | Copy files | IMPLEMENTED | — | Organizer.plan and execute · type categories, templates, exclusive rename, copy, Finder tags, ZIP |
| ORG-007 | Tag files | IMPLEMENTED | — | Organizer.plan and execute · type categories, templates, exclusive rename, copy, Finder tags, ZIP |
| ORG-008 | Archive files | IMPLEMENTED | — | Organizer.plan and execute · type categories, templates, exclusive rename, copy, Finder tags, ZIP |
| ORG-009 | Rule duplicate detection | IMPLEMENTED | — | Digest, age, bytes, glob, Finder tag and text conditions |
| ORG-010 | Age conditions | IMPLEMENTED | — | Digest, age, bytes, glob, Finder tag and text conditions |
| ORG-011 | Size conditions | IMPLEMENTED | — | Digest, age, bytes, glob, Finder tag and text conditions |
| ORG-012 | Type conditions | IMPLEMENTED | — | Digest, age, bytes, glob, Finder tag and text conditions |
| ORG-013 | Metadata conditions | IMPLEMENTED | — | Digest, age, bytes, glob, Finder tag and text conditions |
| ORG-014 | Content conditions | IMPLEMENTED | — | Digest, age, bytes, glob, Finder tag and text conditions |
| ORG-015 | Scheduled organization | IMPLEMENTED | — | Organizer schedules · one-minute polling, hourly and daily checks, stop control |
| ORG-016 | Rule priority | IMPLEMENTED | — | Ordered rule list, chaining, non-mutating file preview |
| ORG-017 | Rule chaining | IMPLEMENTED | — | Ordered rule list, chaining, non-mutating file preview |
| ORG-018 | Rule preview | IMPLEMENTED | — | Ordered rule list, chaining, non-mutating file preview |
| ORG-019 | Dry run | IMPLEMENTED | — | Ordered rule list, chaining, non-mutating file preview |
| ORG-020 | Organization history | IMPLEMENTED | — | SQLite history, identity-checked reverse operations, generated copies moved to Trash |
| ORG-021 | Undo organization | IMPLEMENTED | — | SQLite history, identity-checked reverse operations, generated copies moved to Trash |
| ORG-022 | Recover files | IMPLEMENTED | — | SQLite history, identity-checked reverse operations, generated copies moved to Trash |

## 08 — Menu Bar Manager

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| BAR-001 | Menu item discovery via public APIs | IMPLEMENTED | — | Read-only AX extras discovery with permission. Third-party ordering and visibility changes unavailable via supported interfaces. |
| BAR-002 | Menu item organization | IMPLEMENTED | — | MenuManager and NSStatusItem · HIGHHXAPP menu rows, More submenu, app profiles, searchable tools, shortcuts and pinned meters. |
| BAR-003 | Hidden groups | IMPLEMENTED | — | MenuManager and NSStatusItem · HIGHHXAPP menu rows, More submenu, app profiles, searchable tools, shortcuts and pinned meters. |
| BAR-004 | Expandable sections | IMPLEMENTED | — | MenuManager and NSStatusItem · HIGHHXAPP menu rows, More submenu, app profiles, searchable tools, shortcuts and pinned meters. |
| BAR-005 | Always-visible items | IMPLEMENTED | — | MenuManager and NSStatusItem · HIGHHXAPP menu rows, More submenu, app profiles, searchable tools, shortcuts and pinned meters. |
| BAR-006 | App-specific profiles | IMPLEMENTED | — | MenuManager and NSStatusItem · HIGHHXAPP menu rows, More submenu, app profiles, searchable tools, shortcuts and pinned meters. |
| BAR-007 | Menu bar search | IMPLEMENTED | — | MenuManager and NSStatusItem · HIGHHXAPP menu rows, More submenu, app profiles, searchable tools, shortcuts and pinned meters. |
| BAR-008 | Menu bar shortcuts | IMPLEMENTED | — | MenuManager and NSStatusItem · HIGHHXAPP menu rows, More submenu, app profiles, searchable tools, shortcuts and pinned meters. |
| BAR-009 | Tray integration | IMPLEMENTED | MAC-003 | MenuManager and NSStatusItem · HIGHHXAPP menu rows, More submenu, app profiles, searchable tools, shortcuts and pinned meters. |
| BAR-010 | Menu bar widgets | IMPLEMENTED | — | MenuManager and NSStatusItem · HIGHHXAPP menu rows, More submenu, app profiles, searchable tools, shortcuts and pinned meters. |
| BAR-011 | Tool quick access | IMPLEMENTED | — | MenuManager and NSStatusItem · HIGHHXAPP menu rows, More submenu, app profiles, searchable tools, shortcuts and pinned meters. |
| BAR-012 | CPU widget | IMPLEMENTED | — | widget_readings · requested metrics only. Network counters denied in current sandbox. |
| BAR-013 | RAM widget | IMPLEMENTED | — | widget_readings · requested metrics only. Network counters denied in current sandbox. |
| BAR-014 | Battery widget | IMPLEMENTED | — | widget_readings · requested metrics only. Network counters denied in current sandbox. |
| BAR-015 | Network widget | IMPLEMENTED | — | widget_readings · requested metrics only. Network counters denied in current sandbox. |
| BAR-016 | Widget ordering | IMPLEMENTED | — | MenuManager and NSStatusItem · HIGHHXAPP menu rows, More submenu, app profiles, searchable tools, shortcuts and pinned meters. |
| BAR-017 | Respect public API limits | IMPLEMENTED | — | Read-only AX extras discovery with permission. Third-party ordering and visibility changes unavailable via supported interfaces. |

## 09 — Clipboard Manager

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| CLIP-001 | Clipboard history | IMPLEMENTED | UTIL-006 | ClipboardSession and clipboard_shelf.js session history, type filter and format-preserving copy |
| CLIP-002 | Text entry | EXISTING | UTIL-006 | clipboard_shelf.js |
| CLIP-003 | Image entry | IMPLEMENTED | — | ClipboardSession and clipboard_shelf.js session history, type filter and format-preserving copy |
| CLIP-004 | File entry | IMPLEMENTED | — | ClipboardSession and clipboard_shelf.js session history, type filter and format-preserving copy |
| CLIP-005 | Rich text entry | IMPLEMENTED | — | ClipboardSession and clipboard_shelf.js session history, type filter and format-preserving copy |
| CLIP-006 | Search saved entries | EXISTING | UTIL-006 | clipboard_shelf.js |
| CLIP-007 | Categories | IMPLEMENTED | — | ClipboardSession and clipboard_shelf.js session history, type filter and format-preserving copy |
| CLIP-008 | Pinned entries | EXISTING | UTIL-006 | clipboard_shelf.js |
| CLIP-009 | Collections | EXISTING | UTIL-006 | clipboard_shelf.js |
| CLIP-010 | Entry preview | EXISTING | UTIL-006 | clipboard_shelf.js |
| CLIP-011 | Paste plain text | IMPLEMENTED | — | main.swift ⌘⌥V target paste via Accessibility |
| CLIP-012 | Paste transformations | IMPLEMENTED | — | main.swift ⌘⌥V target paste via Accessibility |
| CLIP-013 | Duplicate filtering | EXISTING | UTIL-006 | clipboard_shelf.js |
| CLIP-014 | Configurable retention | EXISTING | UTIL-006 | clipboard_shelf.js |
| CLIP-015 | Sensitive app exclusions | IMPLEMENTED | — | Foreground allowlist and exclusions, macOS private pasteboard markers for manual saves and monitoring, heuristic credential rejection, ten-minute memory expiry and visible stop control |
| CLIP-016 | Password detection | IMPLEMENTED | UTIL-006 | Foreground allowlist and exclusions, macOS private pasteboard markers for manual saves and monitoring, heuristic credential rejection, ten-minute memory expiry and visible stop control |
| CLIP-017 | Secret detection | IMPLEMENTED | UTIL-006 | Foreground allowlist and exclusions, macOS private pasteboard markers for manual saves and monitoring, heuristic credential rejection, ten-minute memory expiry and visible stop control |
| CLIP-018 | Automatic sensitive item expiration | IMPLEMENTED | — | Foreground allowlist and exclusions, macOS private pasteboard markers for manual saves and monitoring, heuristic credential rejection, ten-minute memory expiry and visible stop control |
| CLIP-019 | Optional encrypted clipboard sync | IMPLEMENTED | — | clipboard_sync.py and mergeShelf, manual encrypted saved text folder merge without deletion propagation |
| CLIP-020 | Global clipboard shortcut | IMPLEMENTED | — | main.swift ⌘⌥V target paste via Accessibility |
| CLIP-021 | Transparent monitoring status | IMPLEMENTED | — | Foreground allowlist and exclusions, macOS private pasteboard markers for manual saves and monitoring, heuristic credential rejection, ten-minute memory expiry and visible stop control |
| CLIP-022 | Configurable monitoring | IMPLEMENTED | — | Foreground allowlist and exclusions, macOS private pasteboard markers for manual saves and monitoring, heuristic credential rejection, ten-minute memory expiry and visible stop control |
| CLIP-023 | Privacy-preserving capture | IMPLEMENTED | — | Foreground allowlist and exclusions, macOS private pasteboard markers for manual saves and monitoring, heuristic credential rejection, ten-minute memory expiry and visible stop control |

## 10 — Window Manager

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| WIN-001 | Snap left | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-002 | Snap right | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-003 | Snap top | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-004 | Snap bottom | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-005 | Quarter layouts | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-006 | Third layouts | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-007 | Center window | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-008 | Maximize | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-009 | Restore | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-010 | Custom width and height | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-011 | Custom position | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-012 | Drag-to-edge snapping | IMPLEMENTED | — | Floating NSPanel, opt-in title drag monitor while open |
| WIN-013 | Keyboard window commands | IMPLEMENTED | — | InputProfiles chord and sequence bindings for native presets |
| WIN-014 | Multi-monitor support | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-015 | Move between displays | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-016 | Save layouts | IMPLEMENTED | — | Named UserDefaults desks, one focused window per running application ID |
| WIN-017 | Per-app layouts | IMPLEMENTED | — | Named UserDefaults desks, one focused window per running application ID |
| WIN-018 | Restore workspace | IMPLEMENTED | — | Named UserDefaults desks, one focused window per running application ID |
| WIN-019 | Layout presets | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-020 | Floating window controls | IMPLEMENTED | — | Floating NSPanel, opt-in title drag monitor while open |
| WIN-021 | Native accessibility API | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |
| WIN-022 | Native window API | IMPLEMENTED | — | WindowLayouts.apply in system.swift, display-relative AX frames with result checks |

## 11 — Visual Disk Analyzer

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| DISK-001 | Disk usage scan | EXISTING | UTIL-001 | disk_workspace.js |
| DISK-002 | Folder sizes | EXISTING | UTIL-001 | disk_workspace.js |
| DISK-003 | Interactive sunburst | EXISTING | — | disk_workspace.js |
| DISK-004 | Treemap | EXISTING | UTIL-001 | disk_workspace.js |
| DISK-005 | Storage categories | IMPLEMENTED | — | Full scan byte categories in disk_inventory.py and disk_workspace.js |
| DISK-006 | Large file discovery | EXISTING | CLN-009 | disk_workspace.js |
| DISK-007 | Duplicate analysis | EXISTING | CLN-011 | disk_workspace.js |
| DISK-008 | External drives | EXISTING | UTIL-001 | disk_workspace.js |
| DISK-009 | Hidden files | EXISTING | UTIL-001 | disk_workspace.js |
| DISK-010 | Type distribution | EXISTING | UTIL-001 | disk_workspace.js |
| DISK-011 | Storage history | EXISTING | UTIL-001 | disk_workspace.js |
| DISK-012 | Storage comparison | EXISTING | UTIL-001 | disk_workspace.js |
| DISK-013 | Search | EXISTING | UTIL-001 | disk_workspace.js |
| DISK-014 | Filter | EXISTING | UTIL-001 | disk_workspace.js |
| DISK-015 | File preview | IMPLEMENTED | — | Quick Look for identity-checked report files |
| DISK-016 | Reveal in file manager | EXISTING | UTIL-001 | disk_workspace.js |
| DISK-017 | Safe cleanup integration | IMPLEMENTED | CLN-025 | disk_workspace.js |
| DISK-018 | Export report | EXISTING | UTIL-001 | disk_workspace.js |
| DISK-019 | Cancel scan | EXISTING | UTIL-001 | disk_workspace.js |
| DISK-020 | Nonblocking background scan | EXISTING | UTIL-001 | disk_workspace.js |

## 12 — System Monitor

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| MON-001 | CPU utilization | EXISTING | — | system_monitor.py |
| MON-002 | Per-core CPU utilization | EXISTING | — | system_monitor.py |
| MON-003 | GPU utilization where available | IMPLEMENTED | — | system_monitor.py conditional IORegistry counters for IOAccelerator, IOBlockStorageDriver, AppleSmartBattery, IOHWSensor and IOHWControl. No readings exposed in sandbox |
| MON-004 | Memory usage | IMPLEMENTED | UTIL-002 | system_workspace.js metric deltas, swap, application totals, rolling charts and CPU/RAM alerts |
| MON-005 | Swap usage | IMPLEMENTED | — | system_workspace.js metric deltas, swap, application totals, rolling charts and CPU/RAM alerts |
| MON-006 | Disk activity | IMPLEMENTED | — | system_monitor.py conditional IORegistry counters for IOAccelerator, IOBlockStorageDriver, AppleSmartBattery, IOHWSensor and IOHWControl. No readings exposed in sandbox |
| MON-007 | Disk capacity | EXISTING | UTIL-002 | system_monitor.py |
| MON-008 | Upload rate | IMPLEMENTED | — | system_workspace.js metric deltas, swap, application totals, rolling charts and CPU/RAM alerts |
| MON-009 | Download rate | IMPLEMENTED | — | system_workspace.js metric deltas, swap, application totals, rolling charts and CPU/RAM alerts |
| MON-010 | Battery percentage | EXISTING | — | system_monitor.py |
| MON-011 | Battery health | IMPLEMENTED | — | system_monitor.py conditional IORegistry counters for IOAccelerator, IOBlockStorageDriver, AppleSmartBattery, IOHWSensor and IOHWControl. No readings exposed in sandbox |
| MON-012 | Battery cycles | IMPLEMENTED | — | system_monitor.py conditional IORegistry counters for IOAccelerator, IOBlockStorageDriver, AppleSmartBattery, IOHWSensor and IOHWControl. No readings exposed in sandbox |
| MON-013 | Charging status | EXISTING | — | system_monitor.py |
| MON-014 | Temperature where available | IMPLEMENTED | — | system_monitor.py conditional IORegistry counters for IOAccelerator, IOBlockStorageDriver, AppleSmartBattery, IOHWSensor and IOHWControl. No readings exposed in sandbox |
| MON-015 | Fan speed where available | IMPLEMENTED | — | system_monitor.py conditional IORegistry counters for IOAccelerator, IOBlockStorageDriver, AppleSmartBattery, IOHWSensor and IOHWControl. No readings exposed in sandbox |
| MON-016 | Running processes | EXISTING | UTIL-002 | system_monitor.py |
| MON-017 | Per-application resources | IMPLEMENTED | — | system_workspace.js metric deltas, swap, application totals, rolling charts and CPU/RAM alerts |
| MON-018 | System uptime | EXISTING | UTIL-002 | system_monitor.py |
| MON-019 | Historical charts | IMPLEMENTED | — | system_workspace.js metric deltas, swap, application totals, rolling charts and CPU/RAM alerts |
| MON-020 | Refresh interval | EXISTING | UTIL-002 | system_monitor.py |
| MON-021 | Resource alerts | IMPLEMENTED | — | system_workspace.js metric deltas, swap, application totals, rolling charts and CPU/RAM alerts |
| MON-022 | Menu bar widgets | IMPLEMENTED | BAR-010 | Shared native MenuManager status widgets |
| MON-023 | System tray widgets | IMPLEMENTED | — | Shared native MenuManager status widgets |
| MON-024 | Process search | EXISTING | UTIL-002 | system_monitor.py |
| MON-025 | Process sorting | EXISTING | UTIL-002 | system_monitor.py |
| MON-026 | Safe process termination | IMPLEMENTED | — | Reuses CleanerWorkspace application quit and restricted SIGTERM with confirmation |
| MON-027 | Export diagnostics | EXISTING | UTIL-002 | system_monitor.py |
| MON-028 | Stop polling when closed | EXISTING | — | system_monitor.py |

## 13 — Text Expansion Manager

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| TEXT-001 | System-wide abbreviations | IMPLEMENTED | — | system.swift Abbreviations session opt-in after Space in AX editors with readable ranges, secure-field suppression, native prompts |
| TEXT-002 | Automatic expansion | IMPLEMENTED | — | system.swift Abbreviations session opt-in after Space in AX editors with readable ranges, secure-field suppression, native prompts |
| TEXT-003 | Snippet collections | IMPLEMENTED | — | expansion.js collections, presets, counts and JSON exchange |
| TEXT-004 | Dynamic placeholders | IMPLEMENTED | — | system.swift Abbreviations session opt-in after Space in AX editors with readable ranges, secure-field suppression, native prompts |
| TEXT-005 | Date variable | IMPLEMENTED | — | system.swift Abbreviations session opt-in after Space in AX editors with readable ranges, secure-field suppression, native prompts |
| TEXT-006 | Time variable | IMPLEMENTED | — | system.swift Abbreviations session opt-in after Space in AX editors with readable ranges, secure-field suppression, native prompts |
| TEXT-007 | Clipboard variable | IMPLEMENTED | — | Abbreviations prompts before insertion and checks private pasteboard markers and change count via ClipboardSession.shareableText. |
| TEXT-008 | Cursor positioning | IMPLEMENTED | — | system.swift Abbreviations session opt-in after Space in AX editors with readable ranges, secure-field suppression, native prompts |
| TEXT-009 | Fill-in templates | IMPLEMENTED | — | system.swift Abbreviations session opt-in after Space in AX editors with readable ranges, secure-field suppression, native prompts |
| TEXT-010 | Email templates | IMPLEMENTED | — | expansion.js collections, presets, counts and JSON exchange |
| TEXT-011 | Code templates | IMPLEMENTED | — | expansion.js collections, presets, counts and JSON exchange |
| TEXT-012 | App-specific snippets | IMPLEMENTED | — | system.swift Abbreviations session opt-in after Space in AX editors with readable ranges, secure-field suppression, native prompts |
| TEXT-013 | Case-sensitive triggers | IMPLEMENTED | — | system.swift Abbreviations session opt-in after Space in AX editors with readable ranges, secure-field suppression, native prompts |
| TEXT-014 | Expansion statistics | IMPLEMENTED | — | expansion.js collections, presets, counts and JSON exchange |
| TEXT-015 | Import snippets | IMPLEMENTED | — | expansion.js collections, presets, counts and JSON exchange |
| TEXT-016 | Export snippets | IMPLEMENTED | — | expansion.js collections, presets, counts and JSON exchange |
| TEXT-017 | Optional encrypted snippet sync | IMPLEMENTED | — | Manual AES-GCM folder merge using shared mergeShelf, latest edit per ID |
| TEXT-018 | Global snippet search | IMPLEMENTED | — | Global launcher snip search and raw template copy |
| TEXT-019 | Suppress in detectable password fields | IMPLEMENTED | — | system.swift Abbreviations session opt-in after Space in AX editors with readable ranges, secure-field suppression, native prompts |

## 14 — Advanced Task Manager

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| TASK-001 | Inbox | IMPLEMENTED | — | Project Planner lists, date capture, drag destinations, task_details and task_history tables |
| TASK-002 | Today | IMPLEMENTED | — | Project Planner lists, date capture, drag destinations, task_details and task_history tables |
| TASK-003 | Upcoming | IMPLEMENTED | — | Project Planner lists, date capture, drag destinations, task_details and task_history tables |
| TASK-004 | Anytime | IMPLEMENTED | — | Project Planner lists, date capture, drag destinations, task_details and task_history tables |
| TASK-005 | Someday | IMPLEMENTED | — | Project Planner lists, date capture, drag destinations, task_details and task_history tables |
| TASK-006 | Projects | EXISTING | PROJECT-001 | project_store.py |
| TASK-007 | Areas | IMPLEMENTED | — | Project Planner lists, date capture, drag destinations, task_details and task_history tables |
| TASK-008 | Subtasks | EXISTING | PROJECT-004 | project_store.py |
| TASK-009 | Checklists | IMPLEMENTED | — | Project Planner lists, date capture, drag destinations, task_details and task_history tables |
| TASK-010 | Recurrence | EXISTING | PROJECT-012 | project_store.py |
| TASK-011 | Deadlines | EXISTING | PROJECT-010 | project_store.py |
| TASK-012 | Priorities | EXISTING | PROJECT-005 | project_store.py |
| TASK-013 | Tags | EXISTING | PROJECT-008 | project_store.py |
| TASK-014 | Reminders | EXISTING | PROJECT-032 | project_store.py |
| TASK-015 | Calendar integration | IMPLEMENTED | PROJECT-019 | Project Calendar and filtered iCalendar deadline export |
| TASK-016 | Drag-and-drop organization | IMPLEMENTED | — | Project Planner lists, date capture, drag destinations, task_details and task_history tables |
| TASK-017 | Quick capture | IMPLEMENTED | — | Project Planner lists, date capture, drag destinations, task_details and task_history tables |
| TASK-018 | Natural-language dates | IMPLEMENTED | — | Project Planner lists, date capture, drag destinations, task_details and task_history tables |
| TASK-019 | Dependencies | EXISTING | PROJECT-013 | project_store.py |
| TASK-020 | Task history | IMPLEMENTED | PROJECT-031 | Project Planner lists, date capture, drag destinations, task_details and task_history tables |
| TASK-021 | Completed archive | IMPLEMENTED | — | Project Planner lists, date capture, drag destinations, task_details and task_history tables |
| TASK-022 | Progress statistics | EXISTING | PROJECT-027 | project_store.py |
| TASK-023 | Cross-device task sync | IMPLEMENTED | — | Manual encrypted project folder merge, conflict choices, task UUID references. Up to 1,500 tasks and 5 MB encrypted file, no deletion propagation |
| TASK-024 | Reuse project records | EXISTING | — | project_store.py |
| TASK-025 | Reuse productivity records | EXISTING | — | project_store.py |

## 15 — File Transfer Manager

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| XFER-001 | FTP | IMPLEMENTED | — | transfers.py curl and OpenSSH, explicit FTPS, legacy SCP with SFTP listing, HTTPS DAV and path-style S3, Keychain. Remote validation pending |
| XFER-002 | FTPS | IMPLEMENTED | — | transfers.py curl and OpenSSH, explicit FTPS, legacy SCP with SFTP listing, HTTPS DAV and path-style S3, Keychain. Remote validation pending |
| XFER-003 | SFTP | IMPLEMENTED | — | transfers.py curl and OpenSSH, explicit FTPS, legacy SCP with SFTP listing, HTTPS DAV and path-style S3, Keychain. Remote validation pending |
| XFER-004 | SCP | IMPLEMENTED | — | transfers.py curl and OpenSSH, explicit FTPS, legacy SCP with SFTP listing, HTTPS DAV and path-style S3, Keychain. Remote validation pending |
| XFER-005 | WebDAV | IMPLEMENTED | — | transfers.py curl and OpenSSH, explicit FTPS, legacy SCP with SFTP listing, HTTPS DAV and path-style S3, Keychain. Remote validation pending |
| XFER-006 | S3-compatible storage | IMPLEMENTED | — | transfers.py curl and OpenSSH, explicit FTPS, legacy SCP with SFTP listing, HTTPS DAV and path-style S3, Keychain. Remote validation pending |
| XFER-007 | Local browsing | IMPLEMENTED | — | transfers.js dual panes, UTF-8 version checks, supported POSIX modes, recursive missing-file sync, rename or skip conflicts |
| XFER-008 | Remote browsing | IMPLEMENTED | SSH-003 | transfers.js dual panes, UTF-8 version checks, supported POSIX modes, recursive missing-file sync, rename or skip conflicts |
| XFER-009 | Dual-pane management | IMPLEMENTED | — | transfers.js dual panes, UTF-8 version checks, supported POSIX modes, recursive missing-file sync, rename or skip conflicts |
| XFER-010 | Upload queue | IMPLEMENTED | — | Three workers, stage progress and download bytes, process pause within server timeout, retry, SHA-256 readback, rate limits and SQLite history |
| XFER-011 | Download queue | IMPLEMENTED | — | Three workers, stage progress and download bytes, process pause within server timeout, retry, SHA-256 readback, rate limits and SQLite history |
| XFER-012 | Parallel transfers | IMPLEMENTED | — | Three workers, stage progress and download bytes, process pause within server timeout, retry, SHA-256 readback, rate limits and SQLite history |
| XFER-013 | Progress | IMPLEMENTED | — | Three workers, stage progress and download bytes, process pause within server timeout, retry, SHA-256 readback, rate limits and SQLite history |
| XFER-014 | Pause where supported | IMPLEMENTED | — | Three workers, stage progress and download bytes, process pause within server timeout, retry, SHA-256 readback, rate limits and SQLite history |
| XFER-015 | Resume where supported | IMPLEMENTED | — | Three workers, stage progress and download bytes, process pause within server timeout, retry, SHA-256 readback, rate limits and SQLite history |
| XFER-016 | Retries | IMPLEMENTED | — | Three workers, stage progress and download bytes, process pause within server timeout, retry, SHA-256 readback, rate limits and SQLite history |
| XFER-017 | History | IMPLEMENTED | — | Three workers, stage progress and download bytes, process pause within server timeout, retry, SHA-256 readback, rate limits and SQLite history |
| XFER-018 | Profiles | IMPLEMENTED | SSH-008 | transfers.py curl and OpenSSH, explicit FTPS, legacy SCP with SFTP listing, HTTPS DAV and path-style S3, Keychain. Remote validation pending |
| XFER-019 | Secure credentials | IMPLEMENTED | SEC-019 | transfers.py curl and OpenSSH, explicit FTPS, legacy SCP with SFTP listing, HTTPS DAV and path-style S3, Keychain. Remote validation pending |
| XFER-020 | Remote editing | IMPLEMENTED | SSH-004 | transfers.js dual panes, UTF-8 version checks, supported POSIX modes, recursive missing-file sync, rename or skip conflicts |
| XFER-021 | Remote folder creation | IMPLEMENTED | — | transfers.js dual panes, UTF-8 version checks, supported POSIX modes, recursive missing-file sync, rename or skip conflicts |
| XFER-022 | Remote permissions | IMPLEMENTED | — | transfers.js dual panes, UTF-8 version checks, supported POSIX modes, recursive missing-file sync, rename or skip conflicts |
| XFER-023 | Directory synchronization | IMPLEMENTED | — | transfers.js dual panes, UTF-8 version checks, supported POSIX modes, recursive missing-file sync, rename or skip conflicts |
| XFER-024 | Verification | IMPLEMENTED | — | Three workers, stage progress and download bytes, process pause within server timeout, retry, SHA-256 readback, rate limits and SQLite history |
| XFER-025 | Conflict resolution | IMPLEMENTED | — | transfers.js dual panes, UTF-8 version checks, supported POSIX modes, recursive missing-file sync, rename or skip conflicts |
| XFER-026 | Bandwidth control | IMPLEMENTED | — | Three workers, stage progress and download bytes, process pause within server timeout, retry, SHA-256 readback, rate limits and SQLite history |
| XFER-027 | Prefer encrypted connections | IMPLEMENTED | — | transfers.py curl and OpenSSH, explicit FTPS, legacy SCP with SFTP listing, HTTPS DAV and path-style S3, Keychain. Remote validation pending |
| XFER-028 | Insecure connection warning | IMPLEMENTED | — | transfers.py curl and OpenSSH, explicit FTPS, legacy SCP with SFTP listing, HTTPS DAV and path-style S3, Keychain. Remote validation pending |

## 16 — Network Monitor and Firewall

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| NET-001 | Active connections | IMPLEMENTED | — | network_activity.py lsof, nettop, manual DNS and network_activity.js session counters, alerts, charts and export. Live counters unverified |
| NET-002 | Application-specific connections | IMPLEMENTED | — | network_activity.py lsof, nettop, manual DNS and network_activity.js session counters, alerts, charts and export. Live counters unverified |
| NET-003 | Incoming traffic statistics | IMPLEMENTED | — | network_activity.py lsof, nettop, manual DNS and network_activity.js session counters, alerts, charts and export. Live counters unverified |
| NET-004 | Outgoing traffic statistics | IMPLEMENTED | — | network_activity.py lsof, nettop, manual DNS and network_activity.js session counters, alerts, charts and export. Live counters unverified |
| NET-005 | Destination hostname | IMPLEMENTED | — | network_activity.py lsof, nettop, manual DNS and network_activity.js session counters, alerts, charts and export. Live counters unverified |
| NET-006 | Destination IP | IMPLEMENTED | — | network_activity.py lsof, nettop, manual DNS and network_activity.js session counters, alerts, charts and export. Live counters unverified |
| NET-007 | Connection history | IMPLEMENTED | — | network_activity.py lsof, nettop, manual DNS and network_activity.js session counters, alerts, charts and export. Live counters unverified |
| NET-008 | Network usage charts | IMPLEMENTED | — | network_activity.py lsof, nettop, manual DNS and network_activity.js session counters, alerts, charts and export. Live counters unverified |
| NET-009 | Application bandwidth | IMPLEMENTED | — | network_activity.py lsof, nettop, manual DNS and network_activity.js session counters, alerts, charts and export. Live counters unverified |
| NET-010 | Domain filtering | IMPLEMENTED | — | Ordered preview and alert rules in network_activity.js. SocketPolicy evaluates the applied profile in the signed extension. Live deployment pending. |
| NET-011 | IP filtering | IMPLEMENTED | — | Ordered preview and alert rules in network_activity.js. SocketPolicy evaluates the applied profile in the signed extension. Live deployment pending. |
| NET-012 | App-specific rules | IMPLEMENTED | — | Ordered preview and alert rules in network_activity.js. SocketPolicy evaluates the applied profile in the signed extension. Live deployment pending. |
| NET-013 | Allow rules | IMPLEMENTED | — | Ordered preview and alert rules in network_activity.js. SocketPolicy evaluates the applied profile in the signed extension. Live deployment pending. |
| NET-014 | Deny rules | IMPLEMENTED | — | Ordered preview and alert rules in network_activity.js. SocketPolicy evaluates the applied profile in the signed extension. Live deployment pending. |
| NET-015 | Temporary permissions | IMPLEMENTED | — | Ordered preview and alert rules in network_activity.js. SocketPolicy evaluates the applied profile in the signed extension. Live deployment pending. |
| NET-016 | Connection alerts | IMPLEMENTED | — | network_activity.py lsof, nettop, manual DNS and network_activity.js session counters, alerts, charts and export. Live counters unverified |
| NET-017 | Network profiles | IMPLEMENTED | — | Ordered preview and alert rules in network_activity.js. SocketPolicy evaluates the applied profile in the signed extension. Live deployment pending. |
| NET-018 | Rule import | IMPLEMENTED | — | Ordered preview and alert rules in network_activity.js. SocketPolicy evaluates the applied profile in the signed extension. Live deployment pending. |
| NET-019 | Rule export | IMPLEMENTED | — | Ordered preview and alert rules in network_activity.js. SocketPolicy evaluates the applied profile in the signed extension. Live deployment pending. |
| NET-020 | DNS diagnostics | IMPLEMENTED | — | network_activity.py lsof, nettop, manual DNS and network_activity.js session counters, alerts, charts and export. Live counters unverified |
| NET-021 | Network activity reports | IMPLEMENTED | — | network_activity.py lsof, nettop, manual DNS and network_activity.js session counters, alerts, charts and export. Live counters unverified |
| NET-022 | Enforcement via public APIs | IMPLEMENTED | — | NetworkFilter.swift applies socket settings and returns allow/drop verdicts. NetworkPolicyController validates ordered rules and reads preferences back. Late endpoints are rechecked on first data without reading payloads. Live enforcement awaits approved activation and flow verification. |
| NET-023 | Authorized macOS Network Extension deployment | IMPLEMENTED | — | native_share_build.py staged host and provider, signing preflight, entitlement generation, versioned upgrades and deactivation. Deployment requires Developer ID, two profiles, notarization for distribution, installation and authorization. |
| NET-024 | Confirm enforcement before showing blocked state | IMPLEMENTED | — | Observation-only labels. No blocked or authorized traffic claims |

## 17 — Image Editing Studio

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| IMG-001 | Open image | EXISTING | — | capture_editor.js |
| IMG-002 | Export image | EXISTING | UTIL-005 | capture_editor.js |
| IMG-003 | Crop | EXISTING | CAPTURE-013 | capture_editor.js |
| IMG-004 | Resize | EXISTING | UTIL-005 | capture_editor.js |
| IMG-005 | Rotate | EXISTING | UTIL-005 | capture_editor.js |
| IMG-006 | Flip | EXISTING | UTIL-005 | capture_editor.js |
| IMG-007 | Layers | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-008 | Layer groups | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-009 | Layer opacity | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-010 | Blend modes | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-011 | Selection tools | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-012 | Masks | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-013 | Drawing tools | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-014 | Brushes | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-015 | Eraser | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-016 | Shapes | IMPLEMENTED | CAPTURE-015 | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-017 | Text layers | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-018 | Color picker | EXISTING | — | capture_editor.js |
| IMG-019 | Gradients | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-020 | Exposure | IMPLEMENTED | — | Exposure and RGB, midpoint tone curve, black and white levels, spatial filters, color-key masking, batch and GIF exports. Browser canvas acceleration where enabled, pixel kernels on CPU |
| IMG-021 | Contrast | EXISTING | — | capture_editor.js |
| IMG-022 | Saturation | EXISTING | — | capture_editor.js |
| IMG-023 | Color balance | IMPLEMENTED | — | Exposure and RGB, midpoint tone curve, black and white levels, spatial filters, color-key masking, batch and GIF exports. Browser canvas acceleration where enabled, pixel kernels on CPU |
| IMG-024 | Curves | IMPLEMENTED | — | Exposure and RGB, midpoint tone curve, black and white levels, spatial filters, color-key masking, batch and GIF exports. Browser canvas acceleration where enabled, pixel kernels on CPU |
| IMG-025 | Levels | IMPLEMENTED | — | Exposure and RGB, midpoint tone curve, black and white levels, spatial filters, color-key masking, batch and GIF exports. Browser canvas acceleration where enabled, pixel kernels on CPU |
| IMG-026 | Blur | IMPLEMENTED | CAPTURE-019 | Exposure and RGB, midpoint tone curve, black and white levels, spatial filters, color-key masking, batch and GIF exports. Browser canvas acceleration where enabled, pixel kernels on CPU |
| IMG-027 | Sharpen | IMPLEMENTED | — | Exposure and RGB, midpoint tone curve, black and white levels, spatial filters, color-key masking, batch and GIF exports. Browser canvas acceleration where enabled, pixel kernels on CPU |
| IMG-028 | Image filters | IMPLEMENTED | — | Exposure and RGB, midpoint tone curve, black and white levels, spatial filters, color-key masking, batch and GIF exports. Browser canvas acceleration where enabled, pixel kernels on CPU |
| IMG-029 | Background removal where supported | IMPLEMENTED | — | Exposure and RGB, midpoint tone curve, black and white levels, spatial filters, color-key masking, batch and GIF exports. Browser canvas acceleration where enabled, pixel kernels on CPU |
| IMG-030 | Retouching | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-031 | Undo | EXISTING | CAPTURE-022 | capture_editor.js |
| IMG-032 | Redo | EXISTING | CAPTURE-023 | capture_editor.js |
| IMG-033 | Non-destructive editing | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |
| IMG-034 | Batch processing | IMPLEMENTED | — | Exposure and RGB, midpoint tone curve, black and white levels, spatial filters, color-key masking, batch and GIF exports. Browser canvas acceleration where enabled, pixel kernels on CPU |
| IMG-035 | PNG export | EXISTING | UTIL-005 | capture_editor.js |
| IMG-036 | JPEG export | EXISTING | UTIL-005 | capture_editor.js |
| IMG-037 | WebP export | EXISTING | UTIL-005 | capture_editor.js |
| IMG-038 | Other supported export formats | IMPLEMENTED | — | Exposure and RGB, midpoint tone curve, black and white levels, spatial filters, color-key masking, batch and GIF exports. Browser canvas acceleration where enabled, pixel kernels on CPU |
| IMG-039 | Hardware acceleration | IMPLEMENTED | — | Exposure and RGB, midpoint tone curve, black and white levels, spatial filters, color-key masking, batch and GIF exports. Browser canvas acceleration where enabled, pixel kernels on CPU |
| IMG-040 | Dedicated professional workspace | IMPLEMENTED | — | image_studio.js layered canvas, group visibility, rectangular selections, paintable masks, editable text until paint or transform, clone retouch, reversible adjustments |

## 18 — Audio Recording Studio

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| AUDIO-001 | Microphone recording | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-002 | System audio recording | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-003 | Application audio where supported | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-004 | Multiple sources | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-005 | Audio mixer | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-006 | Input gain | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-007 | Volume controls | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-008 | Level meters | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-009 | Waveform | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-010 | Input monitoring | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-011 | Pause recording | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-012 | Resume recording | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-013 | Scheduled recording | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-014 | Audio trim | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-015 | Normalization | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-016 | Noise reduction | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-017 | Equalizer | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-018 | Compression | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-019 | Recording presets | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-020 | Recording history | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-021 | WAV export | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-022 | MP3 export | IMPLEMENTED | — | Conversion workspace LAME or FFmpeg and installed native codecs. MP3 fixture encoded |
| AUDIO-023 | AAC export | IMPLEMENTED | — | studio_aac.js local AAC-LC encoder and audio_studio.js ADTS export. Chromium decoder checked frame boundaries, frequency and peak level. |
| AUDIO-024 | Other supported exports | IMPLEMENTED | — | Conversion workspace LAME or FFmpeg and installed native codecs. MP3 fixture encoded |
| AUDIO-025 | Native audio APIs | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-026 | Capture permission | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |
| AUDIO-027 | Active recording indicator | IMPLEMENTED | — | audio_studio.js mono Web Audio mixer, session history, microphone noise suppression constraint, WAV mastering and ScreenCaptureKit system or application audio. Live capture pending |

## 19 — Premium Markdown Editor

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| MD-001 | Live rendering | EXISTING | NOTES-002 | notes.js |
| MD-002 | WYSIWYG editing | EXISTING | NOTES-003 | notes.js |
| MD-003 | Source mode | EXISTING | NOTES-001 | notes.js |
| MD-004 | Split preview | EXISTING | NOTES-004 | notes.js |
| MD-005 | Focus mode | EXISTING | NOTES-051 | notes.js |
| MD-006 | Typewriter mode | IMPLEMENTED | — | source_editor.js typing alignment, per-note document styles, scoped CSS, print/PDF, standalone HTML, WordBook draft export, live statistics |
| MD-007 | Outline | EXISTING | NOTES-033 | notes.js |
| MD-008 | Tables | IMPLEMENTED | — | Source insertions use shared tables, language token highlighting, bounded MathML LaTeX grammar and local Mermaid graph types. Unsupported syntax stays local |
| MD-009 | Code blocks | EXISTING | — | notes.js |
| MD-010 | Syntax highlighting | IMPLEMENTED | — | Source insertions use shared tables, language token highlighting, bounded MathML LaTeX grammar and local Mermaid graph types. Unsupported syntax stays local |
| MD-011 | Math rendering | IMPLEMENTED | — | Source insertions use shared tables, language token highlighting, bounded MathML LaTeX grammar and local Mermaid graph types. Unsupported syntax stays local |
| MD-012 | LaTeX | IMPLEMENTED | — | Source insertions use shared tables, language token highlighting, bounded MathML LaTeX grammar and local Mermaid graph types. Unsupported syntax stays local |
| MD-013 | Mermaid diagrams | IMPLEMENTED | DIAGRAM-001 | Source insertions use shared tables, language token highlighting, bounded MathML LaTeX grammar and local Mermaid graph types. Unsupported syntax stays local |
| MD-014 | Footnotes | EXISTING | NOTES-035 | notes.js |
| MD-015 | Citations | EXISTING | NOTES-036 | notes.js |
| MD-016 | Front matter | EXISTING | NOTES-021 | notes.js |
| MD-017 | Embedded images | EXISTING | NOTES-042 | notes.js |
| MD-018 | Internal links | EXISTING | NOTES-010 | notes.js |
| MD-019 | Backlinks | EXISTING | NOTES-011 | notes.js |
| MD-020 | Document themes | IMPLEMENTED | — | source_editor.js typing alignment, per-note document styles, scoped CSS, print/PDF, standalone HTML, WordBook draft export, live statistics |
| MD-021 | Custom CSS | IMPLEMENTED | — | source_editor.js typing alignment, per-note document styles, scoped CSS, print/PDF, standalone HTML, WordBook draft export, live statistics |
| MD-022 | PDF export | IMPLEMENTED | NOTES-054 | source_editor.js typing alignment, per-note document styles, scoped CSS, print/PDF, standalone HTML, WordBook draft export, live statistics |
| MD-023 | HTML export | IMPLEMENTED | NOTES-054 | source_editor.js typing alignment, per-note document styles, scoped CSS, print/PDF, standalone HTML, WordBook draft export, live statistics |
| MD-024 | DOCX export | IMPLEMENTED | — | source_editor.js typing alignment, per-note document styles, scoped CSS, print/PDF, standalone HTML, WordBook draft export, live statistics |
| MD-025 | Print layouts | IMPLEMENTED | — | source_editor.js typing alignment, per-note document styles, scoped CSS, print/PDF, standalone HTML, WordBook draft export, live statistics |
| MD-026 | Word count | EXISTING | — | notes.js |
| MD-027 | Reading time | IMPLEMENTED | — | source_editor.js typing alignment, per-note document styles, scoped CSS, print/PDF, standalone HTML, WordBook draft export, live statistics |
| MD-028 | Document statistics | IMPLEMENTED | — | source_editor.js typing alignment, per-note document styles, scoped CSS, print/PDF, standalone HTML, WordBook draft export, live statistics |
| MD-029 | Autosave | EXISTING | — | notes.js |
| MD-030 | Revision history | EXISTING | NOTES-045 | notes.js |
| MD-031 | Reuse existing editor | EXISTING | NOTES-001 | notes.js |

## 20 — Focus and Distraction Blocking

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| FOCUS-001 | Pomodoro timer | EXISTING | PRODUCT-007 | plugins.js |
| FOCUS-002 | Custom sessions | EXISTING | PRODUCT-008 | plugins.js |
| FOCUS-003 | Short breaks | EXISTING | PRODUCT-009 | plugins.js |
| FOCUS-004 | Long breaks | EXISTING | — | plugins.js |
| FOCUS-005 | Session history | EXISTING | — | plugins.js |
| FOCUS-006 | Productivity statistics | IMPLEMENTED | — | plugins.js Pomodoro weekly totals, while-open schedules, profiles, generated ambience, status item and encrypted history merge with project/task links |
| FOCUS-007 | Daily goals | EXISTING | — | plugins.js |
| FOCUS-008 | App blocking | IMPLEMENTED | — | main.swift focusTick hides targeted foreground app or Safari/Chrome on matching URL during active sessions. Pause, stop and disable controls. Foreground access only, no traffic filtering |
| FOCUS-009 | Website blocking | IMPLEMENTED | — | main.swift focusTick hides targeted foreground app or Safari/Chrome on matching URL during active sessions. Pause, stop and disable controls. Foreground access only, no traffic filtering |
| FOCUS-010 | Scheduled sessions | IMPLEMENTED | — | plugins.js Pomodoro weekly totals, while-open schedules, profiles, generated ambience, status item and encrypted history merge with project/task links |
| FOCUS-011 | Focus profiles | IMPLEMENTED | — | plugins.js Pomodoro weekly totals, while-open schedules, profiles, generated ambience, status item and encrypted history merge with project/task links |
| FOCUS-012 | App allowlist | IMPLEMENTED | — | main.swift focusTick hides targeted foreground app or Safari/Chrome on matching URL during active sessions. Pause, stop and disable controls. Foreground access only, no traffic filtering |
| FOCUS-013 | Website allowlist | IMPLEMENTED | — | main.swift focusTick hides targeted foreground app or Safari/Chrome on matching URL during active sessions. Pause, stop and disable controls. Foreground access only, no traffic filtering |
| FOCUS-014 | Ambient sounds | IMPLEMENTED | — | plugins.js Pomodoro weekly totals, while-open schedules, profiles, generated ambience, status item and encrypted history merge with project/task links |
| FOCUS-015 | Notifications | EXISTING | — | plugins.js |
| FOCUS-016 | Menu bar timer | IMPLEMENTED | — | plugins.js Pomodoro weekly totals, while-open schedules, profiles, generated ambience, status item and encrypted history merge with project/task links |
| FOCUS-017 | Tray timer | IMPLEMENTED | — | plugins.js Pomodoro weekly totals, while-open schedules, profiles, generated ambience, status item and encrypted history merge with project/task links |
| FOCUS-018 | Focus sync | IMPLEMENTED | — | plugins.js Pomodoro weekly totals, while-open schedules, profiles, generated ambience, status item and encrypted history merge with project/task links |
| FOCUS-019 | Task integration | IMPLEMENTED | — | plugins.js Pomodoro weekly totals, while-open schedules, profiles, generated ambience, status item and encrypted history merge with project/task links |
| FOCUS-020 | Project integration | IMPLEMENTED | — | plugins.js Pomodoro weekly totals, while-open schedules, profiles, generated ambience, status item and encrypted history merge with project/task links |
| FOCUS-021 | Supported blocking API | IMPLEMENTED | — | main.swift focusTick hides targeted foreground app or Safari/Chrome on matching URL during active sessions. Pause, stop and disable controls. Foreground access only, no traffic filtering |
| FOCUS-022 | End blocking session | IMPLEMENTED | — | main.swift focusTick hides targeted foreground app or Safari/Chrome on matching URL during active sessions. Pause, stop and disable controls. Foreground access only, no traffic filtering |
| FOCUS-023 | Disable blocking | IMPLEMENTED | — | main.swift focusTick hides targeted foreground app or Safari/Chrome on matching URL during active sessions. Pause, stop and disable controls. Foreground access only, no traffic filtering |

## 21 — Natural-Language Calculator

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| CALC-001 | Natural-language math | IMPLEMENTED | — | calculation_workspace.js question forms, discounts, date and time arithmetic, returns, radix and complement operations, local recent lines, user-supplied UTC timestamps |
| CALC-002 | Multiline calculations | EXISTING | UTIL-003 | calculation_workspace.js |
| CALC-003 | Variables | EXISTING | UTIL-003 | calculation_workspace.js |
| CALC-004 | Previous answer | EXISTING | UTIL-003 | calculation_workspace.js |
| CALC-005 | Percentages | EXISTING | UTIL-003 | calculation_workspace.js |
| CALC-006 | Unit conversions | EXISTING | UTIL-003 | calculation_workspace.js |
| CALC-007 | Currency conversion | EXISTING | — | calculation_workspace.js |
| CALC-008 | Date calculations | IMPLEMENTED | — | calculation_workspace.js question forms, discounts, date and time arithmetic, returns, radix and complement operations, local recent lines, user-supplied UTC timestamps |
| CALC-009 | Time calculations | IMPLEMENTED | — | calculation_workspace.js question forms, discounts, date and time arithmetic, returns, radix and complement operations, local recent lines, user-supplied UTC timestamps |
| CALC-010 | Financial calculations | IMPLEMENTED | — | calculation_workspace.js question forms, discounts, date and time arithmetic, returns, radix and complement operations, local recent lines, user-supplied UTC timestamps |
| CALC-011 | Interest | EXISTING | — | calculation_workspace.js |
| CALC-012 | Loans | EXISTING | — | calculation_workspace.js |
| CALC-013 | Tax | EXISTING | — | calculation_workspace.js |
| CALC-014 | Profit margin | EXISTING | — | calculation_workspace.js |
| CALC-015 | Scientific functions | EXISTING | — | calculation_workspace.js |
| CALC-016 | Programmer operations | IMPLEMENTED | — | calculation_workspace.js question forms, discounts, date and time arithmetic, returns, radix and complement operations, local recent lines, user-supplied UTC timestamps |
| CALC-017 | Calculation history | IMPLEMENTED | — | calculation_workspace.js question forms, discounts, date and time arithmetic, returns, radix and complement operations, local recent lines, user-supplied UTC timestamps |
| CALC-018 | Saved documents | EXISTING | UTIL-003 | calculation_workspace.js guards unsaved edits on switch and reports failed draft writes. |
| CALC-019 | Inline results | EXISTING | UTIL-003 | calculation_workspace.js |
| CALC-020 | Live recalculation | EXISTING | UTIL-003 | calculation_workspace.js |
| CALC-021 | Export calculation report | EXISTING | UTIL-003 | calculation_workspace.js |
| CALC-022 | Deterministic parser | EXISTING | UTIL-003 | calculation_workspace.js |
| CALC-023 | Exchange-rate source | EXISTING | — | calculation_workspace.js |
| CALC-024 | Exchange-rate timestamp | IMPLEMENTED | — | calculation_workspace.js question forms, discounts, date and time arithmetic, returns, radix and complement operations, local recent lines, user-supplied UTC timestamps |
| CALC-025 | Offline rate indication | EXISTING | — | calculation_workspace.js |

