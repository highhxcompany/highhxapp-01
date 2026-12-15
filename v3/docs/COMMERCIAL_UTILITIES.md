# Commercial utilities

[The atomic checklist](../COMMERCIAL_MODULES_CHECKLIST.md) is the source of implementation status. It contains 515 requirements across 21 modules. The master inventory counts each of the 122 overlaps once. Source coverage and live acceptance are tracked separately.

## Desktop workflows

| Module | Entry and operating boundaries |
| --- | --- |
| 01 Cleaner | Disk analyzer → Storage, Uninstall, Startup & login, Running apps, Background tools, Trash & schedules. Scheduled cleanup uses explicitly reviewed identities and runs while open or on the next launch. |
| 02 Capture | Screen capture → native or browser capture. Local history is opt-in. Pin, share and OCR use the edited image. Browser capture capabilities depend on the picker and supplied tracks. |
| 03 Launcher | ⌘⌥K opens shared search. Use app, folder, file, content, bookmark or clip followed by a query. File and content search depend on Spotlight. Import browser bookmark HTML in Commands & bookmarks. |
| 04 Command center | The same palette runs commands, extensions, context actions, aliases and favorites. Workflows prompt before execution. |
| 05 Input | Gesture profiles use opt-in AppKit event observation. Applications may consume gestures first. Accessibility is required for global shortcut sequences and moving windows. |
| 06 Macros | The command editor handles recorded tool actions, selected command shortcuts, scripts, conditions, retries and triggers. Ordinary typing is excluded. Approval is required even for scheduled runs. Stop using Escape or the visible control. |
| 07 Organizer | File organizer → preview, apply, schedules and reverse-order undo. Monitoring polls while open. Runs handle up to 100 matches and skip occupied destinations. |
| 08 Menu | Menu bar manager edits HIGHHXAPP's status item, profiles and widgets. Accessibility can discover exposed third-party items read-only. |
| 09 Clipboard | ⌘⌥V opens the shelf. Monitoring starts off. Foreground app attribution is heuristic. Session entries expire after ten minutes. Rich text is captured manually. Saved text is stored locally without encryption. Paste back requires Accessibility. |
| 10 Windows | Window manager → floating controls. Focus a target app and use presets, custom frames or named desks. Desks restore one focused window per running bundle ID. Closing the panel stops edge monitoring. |
| 11 Disk | The analyzer scans at most 100,000 entries and hashes up to 2 GiB for duplicates. Byte totals are apparent file sizes. Quick Look validates report identities. |
| 12 Monitor | CPU, network and disk rates need consecutive readings. Conditional IORegistry metrics depend on hardware and macOS exposure. Alerts and 120-sample charts run while open. Process controls use the cleaner's restricted actions. |
| 13 Expansion | Text expansion → enable for this session. Space triggers an Accessibility suffix check in supported editable controls. Secure input is excluded where detectable. Clipboard placeholders prompt. Search with snip in the global palette. |
| 14 Tasks | Projects → Planner. Capture deadlines, organize lists and checklists, filter areas, view changes, export deadlines or merge project tasks. The project calendar and dependency graph remain shared. |
| 15 Transfer | File transfers uses SSH keys and trusted hosts for SFTP and legacy SCP. SCP folder browsing requires SFTP. Other profiles use Keychain and curl. FTP is plaintext and requires explicit acknowledgment. FTPS uses explicit TLS. WebDAV and path-style S3 use HTTPS. |
| 16 Network | Network activity shows local connected sockets and application counters. DNS lookup is manual. Allow rules suppress alerts. Deny matches in the monitor are previews. No live enforcement was confirmed. |
| 17 Image | Image studio → import layers, adjust, mask, retouch and export. The 16 MP editor uses canvas compositing and CPU pixel filters. Background removal uses color keying. Text remains adjustable until painted or transformed. Batch export applies selected adjustments. |
| 18 Audio | Audio studio mixes mono at 48 kHz, with takes up to ten minutes. History is session-local. ScreenCaptureKit requires macOS 13 or later and screen and system audio permission. A scheduled recording needs the studio open. WAV and AAC-LC in ADTS are built in. Other codecs require detected encoders. |
| 19 Markdown | Open Markdown source on a note. The split editor uses local MathML and Mermaid subsets, scoped typography CSS, HTML and DOCX export, and the print dialog for PDF. DOCX uses the existing book renderer and its supported markup. |
| 20 Focus | Enable the Pomodoro plugin and open Focus sessions. While active, restrictions hide matched foreground apps. Safari and Chrome site checks require Automation access and hide the browser when the selected tab matches. This is a foreground restriction only. Pause, stop or disable restrictions to end it. |
| 21 Calculator | Calculation documents supports dated offline user rates, date offsets, clock rollover, numerical bases, percentage phrases, returns and a clearable 50-line history. Rate dates without a time use midnight UTC. |

## Safety and persistence

Cleanup never falls back to permanent deletion. File operations revalidate identity. Recovery fails closed at occupied destinations. App removal is limited to supported application locations. Reviewing associated files is separate from removing an app bundle. Use Finder to inspect Trash when macOS cannot return an item.

Transfer jobs stage uploads from a checked source. Downloads publish by exclusive link after SHA-256 readback. Recursive sync copies missing items, skips existing names, and limits a preview to 100 folders, 100 files and 16 levels. Pause suspends a running client and remains subject to server timeouts. A cancelled upload can leave remote data. FTP and SSH preflight checks cannot guarantee exclusive creation against concurrent remote writers. Text edits compare the downloaded version before replacement.

Clipboard text, expansion templates, project tasks and focus history each offer explicit AES-GCM merge through a user-selected folder already synced between devices. Each file uses a fresh salt and nonce and PBKDF2-SHA256 with 600,000 iterations. The passphrase stays in the UI process. Local copies are unencrypted. Deletions do not propagate. Use a separate folder for each project. Project sync covers up to 1,500 tasks within a 5 MB encoded file and leaves attachments, comments, milestones and sprints local.

## External prerequisites

- NET-022 and NET-023 require a Developer ID identity and Apple-authorized profiles for com.highhx.app and com.highhx.app.filter. The opt-in build uses HIGHHX_MAC_SIGNING_IDENTITY, HIGHHX_MAC_PROVISIONING_PROFILE and HIGHHX_FILTER_PROVISIONING_PROFILE. The host requests activation only for a bundled extension, prompts before applying or disabling preferences and reads back the provider ID, enabled state and policy payload. Installation, user approval and live flow validation are outstanding. Signed-app matching uses signing identifiers. The host monitor uses process names.
- Apple signing and notarization remain external. No platform expansion, installer or distribution release is included.

## Verification boundaries

The universal staging build contains arm64 and x86_64 slices in both host and system extension. Its unsigned entitlement templates share a Mach service group. The ARM64 desktop app also assembled locally. Its packaged Python runtime loaded the frontend assets. The macOS 11 deployment target type-checked, and the standalone Network Extension executable linked separately. Chromium loaded 316 registry entries across the existing 14 workspaces and nine palettes. Automated checks include disposable database mutations, encrypted merge, queue conflict rejection, pixel export and mocked credential and telemetry interfaces.

Live Mac acceptance still requires an interactive session and appropriate permission grants for Trash, app removal, login items, process termination, keyboard input, gestures, Accessibility, clipboard, window placement, browser Automation, share sheets, Quick Look, print, downloads and media capture. Vision could not create a pixel buffer in this sandbox. Process, network and hardware probes returned limited or absent data. Remote transfer validation requires authorized disposable endpoints. No live Keychain item, remote account or personal file was used for the checks.


### Local AAC export

Audio Studio first checks actual WebCodecs encoding. If that fails, the local encoder uses a sine-window modified discrete cosine transform and an escape-coded spectral section per 1,024-sample frame. The [MPEG-4 Audio standard, ISO/IEC 14496-3](https://csclub.uwaterloo.ca/~pbarfuss/ISO14496-3-2009.pdf) defines the spectral codes in Table 4.A.12. This implementation targets 48 kHz mono and pads frame boundaries. The ADTS export is independent of the native M4A encoder. The browser test decodes the exported audio and measures its frequency and amplitude.

## Network filter release workflow

Use a **new output directory** for each build. From the repository root, compile without credentials using
`HIGHHX_FILTER_STAGE=1 python3 app.py --build-app build/filter-preview/HIGHHXAPP.app`.
The host and system extension compile together. The two adjacent entitlement files contain an unresolved team variable for inspection. Staging disables activation. Rebuild from source to sign.

For a Developer ID build, unset `HIGHHX_FILTER_STAGE`. Configure the following environment variables in the signing environment.

| Variable | Value |
| --- | --- |
| HIGHHX_MAC_SIGNING_IDENTITY | Full Developer ID Application identity or certificate SHA-1 in the signing keychain |
| HIGHHX_MAC_PROVISIONING_PROFILE | Developer ID profile for com.highhx.app with System Extension installation and Network Extensions |
| HIGHHX_FILTER_PROVISIONING_PROFILE | Developer ID profile for com.highhx.app.filter with Network Extensions |
| HIGHHX_FILTER_BUILD | Increasing numeric bundle version shared by both targets, for example 1.0.2 |

Both profiles must authorize `content-filter-provider-systemextension` for the same team and certificate. Both targets use the macOS app group `TEAMID.com.highhx.app.filter` with the actual team identifier. Its prefix scopes the [Mach service name](https://developer.apple.com/forums/thread/776759). The provider uses [NEFilterDataProvider](https://developer.apple.com/documentation/networkextension/nefilterdataprovider). Build with `python3 app.py --build-app build/filter-release/HIGHHXAPP.app`. The builder signs the inner target first, signs the host and verifies the nested signature. Complete notarization and stapling before distribution. Install in /Applications.

In Network activity, choose a signed application for application-specific rules. Process names in the connection list are preview labels. The first matching unexpired rule wins. Review the native confirmation, approve the extension and content filtering in macOS, and reapply after a requested restart. Changing a local profile does not automatically change macOS preferences. The status check reports saved preferences. On macOS 12 and later it also queries installed extension versions, approval and removal states. Missing hostnames or process identities can prevent matching. Unmatched flows pass. Test actual new connections separately. Disable retains preferences. Remove clears provider preferences before requesting deactivation, so a denied removal can leave an installed extension without a policy. Local rule documents survive both operations.
