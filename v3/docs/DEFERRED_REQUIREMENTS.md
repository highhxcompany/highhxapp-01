# Deferred expansion requirements

DEFERRED rows remain outside the completed commercial source inventory. EXISTING and IMPLEMENTED identify inspected source paths, with acceptance tracked separately. Mapped references retain their original master count.

## 02 — Utility integration

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| INTEG-001 | System Utilities category | IMPLEMENTED | — | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-002 | Automation category | IMPLEMENTED | — | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-003 | Window Management category | IMPLEMENTED | — | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-004 | Capture and Recording category | IMPLEMENTED | — | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-005 | File Management category | IMPLEMENTED | — | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-006 | Network and Security category | IMPLEMENTED | — | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-007 | Creative Studio category | IMPLEMENTED | — | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-008 | Productivity category | IMPLEMENTED | — | feature_catalog.json utilityAreas and All Tools utility category selector |
| INTEG-009 | Registry coverage | IMPLEMENTED | — | frontend_audit.py checks every commercial ID against registered destinations |
| INTEG-010 | Primary navigation access | EXISTING | — | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-011 | Contextual sidebar access | EXISTING | — | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-012 | All Tools access | EXISTING | — | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-013 | Global search access | EXISTING | — | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-014 | Command palette access | EXISTING | — | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-015 | Favorites access | EXISTING | — | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-016 | Pinned tools access | EXISTING | — | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-017 | Shortcut access | EXISTING | — | application_shell.js and feature_registry.js · workspace rail, sidebar, directory, palette, stored pins, favorites and keyboard bindings |
| INTEG-018 | Dedicated frontend per tool | DEFERRED | — | — |
| INTEG-019 | Backend per tool | DEFERRED | — | — |
| INTEG-020 | Native adapters where necessary | DEFERRED | — | — |
| INTEG-021 | Persistent settings | DEFERRED | — | — |
| INTEG-022 | Functional controls | DEFERRED | — | — |
| INTEG-023 | Permission controls | DEFERRED | — | — |
| INTEG-024 | Loading states | DEFERRED | — | — |
| INTEG-025 | Empty states | DEFERRED | — | — |
| INTEG-026 | Error handling | DEFERRED | — | — |
| INTEG-027 | Progress | DEFERRED | — | — |
| INTEG-028 | Relevant history | DEFERRED | — | — |
| INTEG-029 | Configuration | DEFERRED | — | — |
| INTEG-030 | Reuse existing functionality | DEFERRED | — | — |

## 03 — HIGHH interface

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| DESIGN-001 | Luxury Minimal | EXISTING | — | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-002 | Old Money | EXISTING | — | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-003 | Modern Streetwear | EXISTING | — | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-004 | Quiet Luxury | EXISTING | — | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-005 | Royal Premium | EXISTING | — | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-006 | OLED Black | EXISTING | — | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-007 | Pure Light | EXISTING | — | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-008 | Graphite | EXISTING | — | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-009 | Monochrome | EXISTING | — | highh_theme.js HIGHH_PALETTES and persisted palette selector |
| DESIGN-010 | Satoshi | IMPLEMENTED | — | highh_theme.css display headings use locally installed Satoshi with sans fallback. Font binaries not supplied. |
| DESIGN-011 | Inter | EXISTING | — | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-012 | Hairline borders | EXISTING | — | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-013 | Subtle shadows | EXISTING | — | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-014 | Consistent icons | EXISTING | — | highh_components.js shared SVG icon set |
| DESIGN-015 | Professional visualizations | DEFERRED | — | — |
| DESIGN-016 | Resizable panels | IMPLEMENTED | — | workspace_support.js keyboard and pointer sizing with saved widths, application_shell.js sidebar handle |
| DESIGN-017 | Contextual toolbars | DEFERRED | — | — |
| DESIGN-018 | Bento layouts where appropriate | DEFERRED | — | — |
| DESIGN-019 | Smooth transitions | DEFERRED | — | — |
| DESIGN-020 | Consistent spacing | EXISTING | — | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-021 | Dark mode | EXISTING | — | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-022 | Light mode | EXISTING | — | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-023 | Custom accents | EXISTING | — | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-024 | Reduced motion | EXISTING | — | highh_theme.css and highh_theme.js · font stack, spacing, theme tokens, accents and motion rules |
| DESIGN-025 | Selective glass | DEFERRED | — | — |
| DESIGN-026 | Selective gradients | DEFERRED | — | — |
| DESIGN-027 | Selective textures | DEFERRED | — | — |
| DESIGN-028 | Selective animation | DEFERRED | — | — |
| DESIGN-029 | Workflow-specific workspaces | DEFERRED | — | — |
| DESIGN-030 | Screen alignment | DEFERRED | — | — |

## 04 — Shared architecture

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| CORE-001 | Shared business logic | DEFERRED | — | — |
| CORE-002 | Shared components | DEFERRED | — | — |
| CORE-003 | Shared storage interfaces | DEFERRED | — | — |
| CORE-004 | Platform capabilities | DEFERRED | — | — |
| CORE-005 | Native integration adapters | DEFERRED | — | — |
| CORE-006 | Credential abstraction | DEFERRED | PLATFORM-002 | — |
| CORE-007 | Permission abstraction | DEFERRED | — | — |
| CORE-008 | Packaging separation | DEFERRED | — | — |
| CORE-009 | Update abstraction | DEFERRED | PLATFORM-008 | — |
| CORE-010 | Capability matrix | DEFERRED | — | — |

## 05 — macOS

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| APPLE-001 | ARM64 | EXISTING | — | runtime.assemble_app builds both macOS architectures and joins slices with lipo. Linked locally. Intel runtime unverified. |
| APPLE-002 | Intel x64 | EXISTING | — | runtime.assemble_app builds both macOS architectures and joins slices with lipo. Linked locally. Intel runtime unverified. |
| APPLE-003 | Universal builds | EXISTING | — | runtime.assemble_app builds both macOS architectures and joins slices with lipo. Linked locally. Intel runtime unverified. |
| APPLE-004 | App bundle | EXISTING | BUILD-003 | runtime.assemble_app builds both macOS architectures and joins slices with lipo. Linked locally. Intel runtime unverified. |
| APPLE-005 | DMG | DEFERRED | — | — |
| APPLE-006 | Menu bar | DEFERRED | MAC-003 | — |
| APPLE-007 | Notifications | DEFERRED | MAC-004 | — |
| APPLE-008 | Share menus | DEFERRED | MAC-007 | — |
| APPLE-009 | Finder | DEFERRED | MAC-012 | — |
| APPLE-010 | Global shortcuts | DEFERRED | MAC-002 | — |
| APPLE-011 | Keychain | DEFERRED | MAC-005 | — |
| APPLE-012 | Accessibility | DEFERRED | WIN-021 | — |
| APPLE-013 | ScreenCaptureKit | DEFERRED | — | — |
| APPLE-014 | Native audio | DEFERRED | AUDIO-025 | — |
| APPLE-015 | Network Extension APIs | IMPLEMENTED | NET-022 | NetworkFilter.swift and system.swift · linked universal target, deployment and enforcement unverified |
| APPLE-016 | File dialogs | DEFERRED | MAC-011 | — |
| APPLE-017 | Automatic updates | DEFERRED | — | — |
| APPLE-018 | Code signing | BLOCKED | BUILD-018 | Requires a Developer ID signing identity. |
| APPLE-019 | Notarization | BLOCKED | BUILD-019 | Requires Apple notary credentials and a signed build. |

## 06 — Windows

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| PC-001 | x64 | DEFERRED | — | — |
| PC-002 | ARM64 | DEFERRED | — | — |
| PC-003 | Native packaging | DEFERRED | BUILD-020 | — |
| PC-004 | EXE | DEFERRED | — | — |
| PC-005 | MSI or MSIX | DEFERRED | — | — |
| PC-006 | Portable distribution | DEFERRED | — | — |
| PC-007 | Credential Manager | DEFERRED | — | — |
| PC-008 | Notifications | DEFERRED | — | — |
| PC-009 | System tray | DEFERRED | — | — |
| PC-010 | Explorer | DEFERRED | — | — |
| PC-011 | Global shortcuts | DEFERRED | — | — |
| PC-012 | Window management | DEFERRED | — | — |
| PC-013 | Screen capture | DEFERRED | — | — |
| PC-014 | Audio capture | DEFERRED | — | — |
| PC-015 | Process monitoring | DEFERRED | — | — |
| PC-016 | Firewall | DEFERRED | — | — |
| PC-017 | Updates | DEFERRED | — | — |
| PC-018 | Code signing | DEFERRED | — | — |

## 07 — Linux

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| LIN-001 | x64 | DEFERRED | — | — |
| LIN-002 | ARM64 where practical | DEFERRED | — | — |
| LIN-003 | AppImage | DEFERRED | — | — |
| LIN-004 | DEB | DEFERRED | — | — |
| LIN-005 | RPM | DEFERRED | — | — |
| LIN-006 | Portable builds | DEFERRED | — | — |
| LIN-007 | Desktop entry | DEFERRED | — | — |
| LIN-008 | Tray | DEFERRED | — | — |
| LIN-009 | Notifications | DEFERRED | — | — |
| LIN-010 | Secret Service | DEFERRED | — | — |
| LIN-011 | File manager | DEFERRED | — | — |
| LIN-012 | System monitoring | DEFERRED | — | — |
| LIN-013 | Process management | DEFERRED | — | — |
| LIN-014 | Global shortcuts | DEFERRED | — | — |
| LIN-015 | X11 | DEFERRED | — | — |
| LIN-016 | Wayland | DEFERRED | — | — |
| LIN-017 | Desktop portals | DEFERRED | — | — |
| LIN-018 | Screen capture | DEFERRED | — | — |
| LIN-019 | Audio capture | DEFERRED | — | — |
| LIN-020 | Updates | DEFERRED | — | — |

## 08 — iOS and iPadOS

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| IOS-001 | Native iPhone UI | DEFERRED | — | — |
| IOS-002 | Native iPad UI | DEFERRED | — | — |
| IOS-003 | Notes | DEFERRED | — | — |
| IOS-004 | Documents | DEFERRED | — | — |
| IOS-005 | Tasks | DEFERRED | — | — |
| IOS-006 | Calendar | DEFERRED | — | — |
| IOS-007 | Projects | DEFERRED | — | — |
| IOS-008 | Knowledge management | DEFERRED | — | — |
| IOS-009 | File browsing | DEFERRED | — | — |
| IOS-010 | Productivity tools | DEFERRED | — | — |
| IOS-011 | Professional workspaces | DEFERRED | — | — |
| IOS-012 | Permitted clipboard actions | DEFERRED | — | — |
| IOS-013 | Scanning | DEFERRED | — | — |
| IOS-014 | Image editing | DEFERRED | — | — |
| IOS-015 | Audio recording | DEFERRED | — | — |
| IOS-016 | Focus timers | DEFERRED | — | — |
| IOS-017 | Calculator | DEFERRED | — | — |
| IOS-018 | Offline access | DEFERRED | — | — |
| IOS-019 | Sync | DEFERRED | — | — |
| IOS-020 | Face ID | DEFERRED | — | — |
| IOS-021 | Touch ID | DEFERRED | — | — |
| IOS-022 | Keychain | DEFERRED | — | — |
| IOS-023 | Notifications | DEFERRED | — | — |
| IOS-024 | Share extension | DEFERRED | — | — |
| IOS-025 | Home widgets | DEFERRED | — | — |
| IOS-026 | Apple Pencil | DEFERRED | — | — |
| IOS-027 | Split view | DEFERRED | — | — |
| IOS-028 | Multitasking | DEFERRED | — | — |
| IOS-029 | Restrict unsupported desktop controls | DEFERRED | — | — |

## 09 — Android

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| DROID-001 | Native phones | IMPLEMENTED | — | Main.java local editor, scoped storage and native navigation |
| DROID-002 | Native tablets | IMPLEMENTED | — | Main.java local editor, scoped storage and native navigation |
| DROID-003 | Adaptive layout | IMPLEMENTED | — | Main.java local editor, scoped storage and native navigation |
| DROID-004 | Notes | IMPLEMENTED | — | Main.java local editor, scoped storage and native navigation |
| DROID-005 | Documents | IMPLEMENTED | — | Main.java local editor, scoped storage and native navigation |
| DROID-006 | Tasks | IMPLEMENTED | — | Main.java local editor, scoped storage and native navigation |
| DROID-007 | Projects | IMPLEMENTED | — | Main.java local editor, scoped storage and native navigation |
| DROID-008 | Knowledge management | PARTIAL | — | Main.java local editor, scoped storage and native navigation |
| DROID-009 | Professional workspaces | PARTIAL | — | Main.java local editor, scoped storage and native navigation |
| DROID-010 | File management | IMPLEMENTED | — | Main.java local editor, scoped storage and native navigation |
| DROID-011 | Document scanning | DEFERRED | — | — |
| DROID-012 | Image editing | IMPLEMENTED | — | Main.java local editor, scoped storage and native navigation |
| DROID-013 | Audio recording | IMPLEMENTED | — | Main.java local editor, scoped storage and native navigation |
| DROID-014 | Focus tools | IMPLEMENTED | — | Main.java local editor, scoped storage and native navigation |
| DROID-015 | Calculator | IMPLEMENTED | — | Main.java local editor, scoped storage and native navigation |
| DROID-016 | Offline use | IMPLEMENTED | — | Main.java local editor, scoped storage and native navigation |
| DROID-017 | Sync | PARTIAL | — | Sync.java · revision-aware Notes only |
| DROID-018 | Biometric authentication | IMPLEMENTED | — | BiometricPrompt launch lock and AES-GCM Keystore token |
| DROID-019 | Keystore | IMPLEMENTED | — | BiometricPrompt launch lock and AES-GCM Keystore token |
| DROID-020 | Notifications | IMPLEMENTED | — | Focus.java, text share target, Widget.java and persisted JobScheduler |
| DROID-021 | Share targets | IMPLEMENTED | — | Focus.java, text share target, Widget.java and persisted JobScheduler |
| DROID-022 | Home widgets | IMPLEMENTED | — | Focus.java, text share target, Widget.java and persisted JobScheduler |
| DROID-023 | Permitted background sync | IMPLEMENTED | — | Focus.java, text share target, Widget.java and persisted JobScheduler |
| DROID-024 | APK | IMPLEMENTED | — | Direct unsigned SDK build and Gradle product flavors |
| DROID-025 | AAB | IMPLEMENTED | — | Direct unsigned SDK build and Gradle product flavors |
| DROID-026 | Storage restrictions | IMPLEMENTED | — | Storage Access Framework, no accessibility service, scoped background jobs |
| DROID-027 | Accessibility restrictions | IMPLEMENTED | — | Storage Access Framework, no accessibility service, scoped background jobs |
| DROID-028 | Background execution restrictions | IMPLEMENTED | — | Storage Access Framework, no accessibility service, scoped background jobs |

## 10 — Web and PWA

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| WEBAPP-001 | Responsive desktop | DEFERRED | — | — |
| WEBAPP-002 | Tablet layout | DEFERRED | — | — |
| WEBAPP-003 | Mobile layout | DEFERRED | — | — |
| WEBAPP-004 | Installable PWA | DEFERRED | — | — |
| WEBAPP-005 | Service worker | DEFERRED | — | — |
| WEBAPP-006 | Offline caching | DEFERRED | — | — |
| WEBAPP-007 | Local editing | DEFERRED | — | — |
| WEBAPP-008 | Background sync | DEFERRED | — | — |
| WEBAPP-009 | Browser notifications | DEFERRED | — | — |
| WEBAPP-010 | File import | DEFERRED | — | — |
| WEBAPP-011 | File export | DEFERRED | — | — |
| WEBAPP-012 | Secure authentication | DEFERRED | — | — |
| WEBAPP-013 | Cross-device access | DEFERRED | — | — |
| WEBAPP-014 | Shared workspaces | DEFERRED | — | — |
| WEBAPP-015 | Productivity tools | DEFERRED | — | — |
| WEBAPP-016 | Creative tools | DEFERRED | — | — |
| WEBAPP-017 | Developer tools | DEFERRED | — | — |
| WEBAPP-018 | Capability detection | DEFERRED | — | — |
| WEBAPP-019 | Hide unsupported native controls | DEFERRED | — | — |

## 11 — Browser extensions

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| EXTN-001 | Chrome | DEFERRED | — | — |
| EXTN-002 | Edge | DEFERRED | — | — |
| EXTN-003 | Firefox | DEFERRED | — | — |
| EXTN-004 | Safari | DEFERRED | — | — |
| EXTN-005 | Web clipping | DEFERRED | — | — |
| EXTN-006 | Save webpage | DEFERRED | — | — |
| EXTN-007 | Save selection | DEFERRED | — | — |
| EXTN-008 | Save images | DEFERRED | — | — |
| EXTN-009 | Bookmarks | DEFERRED | — | — |
| EXTN-010 | Quick notes | DEFERRED | — | — |
| EXTN-011 | Screenshots where supported | DEFERRED | — | — |
| EXTN-012 | Website blocking | DEFERRED | — | — |
| EXTN-013 | Focus integration | DEFERRED | — | — |
| EXTN-014 | App search | DEFERRED | — | — |
| EXTN-015 | Quick tasks | DEFERRED | — | — |
| EXTN-016 | Context menus | DEFERRED | — | — |
| EXTN-017 | Secure sync | DEFERRED | — | — |
| EXTN-018 | Optional native messaging | DEFERRED | — | — |
| EXTN-019 | Least privilege | DEFERRED | — | — |

## 12 — Credential storage

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| CRED-001 | Unified storage | DEFERRED | PLATFORM-002 | — |
| CRED-002 | macOS Keychain | DEFERRED | MAC-005 | — |
| CRED-003 | Windows Credential Manager | DEFERRED | PC-007 | — |
| CRED-004 | Linux Secret Service | DEFERRED | LIN-010 | — |
| CRED-005 | iOS Keychain | DEFERRED | IOS-022 | — |
| CRED-006 | Android Keystore | DEFERRED | DROID-019 | — |
| CRED-007 | Web authentication | DEFERRED | WEBAPP-012 | — |
| CRED-008 | Encrypted web storage | DEFERRED | — | — |
| CRED-009 | No plaintext configuration | DEFERRED | — | — |
| CRED-010 | No plaintext database credentials | DEFERRED | — | — |
| CRED-011 | Credential migration | DEFERRED | — | — |
| CRED-012 | Credential rotation | DEFERRED | — | — |
| CRED-013 | Credential deletion | DEFERRED | — | — |

## 13 — Cross-device sync

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| DEVICE-001 | Registration | DEFERRED | — | — |
| DEVICE-002 | Device management | DEFERRED | SYNC-024 | — |
| DEVICE-003 | Encrypted sync | DEFERRED | SYNC-025 | — |
| DEVICE-004 | Offline-first edits | DEFERRED | SYNC-015 | — |
| DEVICE-005 | Incremental synchronization | DEFERRED | SYNC-009 | — |
| DEVICE-006 | Conflict detection | DEFERRED | SYNC-013 | — |
| DEVICE-007 | Conflict resolution | DEFERRED | SYNC-014 | — |
| DEVICE-008 | Selective sync | DEFERRED | SYNC-020 | — |
| DEVICE-009 | Documents | DEFERRED | — | — |
| DEVICE-010 | Tasks | DEFERRED | TASK-023 | — |
| DEVICE-011 | Projects | DEFERRED | — | — |
| DEVICE-012 | Settings | DEFERRED | — | — |
| DEVICE-013 | Themes | DEFERRED | — | — |
| DEVICE-014 | Snippets | DEFERRED | TEXT-017 | — |
| DEVICE-015 | Clipboard | DEFERRED | CLIP-019 | — |
| DEVICE-016 | Version history | DEFERRED | SYNC-022 | — |
| DEVICE-017 | Status | DEFERRED | SYNC-019 | — |
| DEVICE-018 | Retries | DEFERRED | SYNC-017 | — |
| DEVICE-019 | Automatic recovery | DEFERRED | — | — |
| DEVICE-020 | Self-hosting | DEFERRED | — | — |
| DEVICE-021 | Account-free local use | DEFERRED | — | — |

## 14 — Platform integrations

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| NATIVE-001 | Notifications | DEFERRED | PLATFORM-003 | — |
| NATIVE-002 | Share menus | DEFERRED | — | — |
| NATIVE-003 | System tray | DEFERRED | — | — |
| NATIVE-004 | Menu bar | DEFERRED | MAC-003 | — |
| NATIVE-005 | Global shortcuts | DEFERRED | PLATFORM-005 | — |
| NATIVE-006 | File associations | DEFERRED | — | — |
| NATIVE-007 | File dialogs | DEFERRED | PLATFORM-012 | — |
| NATIVE-008 | Drag and drop | DEFERRED | — | — |
| NATIVE-009 | Biometric auth | DEFERRED | — | — |
| NATIVE-010 | Credential storage | DEFERRED | PLATFORM-002 | — |
| NATIVE-011 | Startup integration | DEFERRED | — | — |
| NATIVE-012 | Background services | DEFERRED | — | — |
| NATIVE-013 | Native widgets | DEFERRED | — | — |
| NATIVE-014 | Accessibility | DEFERRED | — | — |
| NATIVE-015 | Multiple monitors | DEFERRED | WIN-014 | — |
| NATIVE-016 | Native window management | DEFERRED | PLATFORM-006 | — |
| NATIVE-017 | Explain permissions | DEFERRED | — | — |

## 15 — Updates and distribution

| ID | Acceptance requirement | Status | Counted under | Evidence or remaining constraint |
| --- | --- | --- | --- | --- |
| DIST-001 | Automatic update checks | DEFERRED | BUILD-011 | — |
| DIST-002 | Stable channel | DEFERRED | — | — |
| DIST-003 | Beta channel | DEFERRED | — | — |
| DIST-004 | Nightly channel | DEFERRED | — | — |
| DIST-005 | Release notes | DEFERRED | — | — |
| DIST-006 | Update progress | DEFERRED | — | — |
| DIST-007 | Signed update manifests | DEFERRED | BUILD-015 | — |
| DIST-008 | Package integrity | DEFERRED | BUILD-016 | — |
| DIST-009 | Rollback | DEFERRED | BUILD-017 | — |
| DIST-010 | Recovery | DEFERRED | — | — |
| DIST-011 | Crash diagnostics | DEFERRED | — | — |
| DIST-012 | Optional diagnostic reports | DEFERRED | — | — |
| DIST-013 | Platform installers | DEFERRED | — | — |
| DIST-014 | Reproducible build scripts | DEFERRED | — | — |
| DIST-015 | CI build matrix | DEFERRED | — | — |
| DIST-016 | CD release automation | DEFERRED | BUILD-023 | — |
| DIST-017 | Signing workflows | IMPLEMENTED | — | native_share_build.py preflight and inside-out signing, scripts/release.py notary and stapling workflow. Credentials required. |
| DIST-018 | Distribution workflows | DEFERRED | — | — |

