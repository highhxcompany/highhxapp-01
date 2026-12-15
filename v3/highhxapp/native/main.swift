import Carbon
import Cocoa
import WebKit

func drawIcon(_ r: NSRect) {
    let s = r.width
    let body = NSRect(x: r.minX + s * 0.085, y: r.minY + s * 0.085, width: s * 0.83, height: s * 0.83)
    let path = NSBezierPath(roundedRect: body, xRadius: s * 0.185, yRadius: s * 0.185)
    let top = NSColor(calibratedRed: 1.00, green: 0.78, blue: 0.27, alpha: 1)
    let bottom = NSColor(calibratedRed: 0.98, green: 0.52, blue: 0.10, alpha: 1)
    if let g = NSGradient(starting: top, ending: bottom) {
        g.draw(in: path, angle: -90)
    }
    NSColor.white.withAlphaComponent(0.95).setFill()
    let lx = body.minX + body.width * 0.2
    let widths: [CGFloat] = [0.60, 0.60, 0.38]
    for (i, w) in widths.enumerated() {
        let y = body.maxY - body.height * (0.30 + CGFloat(i) * 0.19)
        let bar = NSRect(x: lx, y: y, width: body.width * w, height: body.height * 0.085)
        NSBezierPath(roundedRect: bar, xRadius: bar.height / 2, yRadius: bar.height / 2).fill()
    }
}

func writeIconset(_ dir: String) {
    _ = NSApplication.shared
    try? FileManager.default.createDirectory(atPath: dir, withIntermediateDirectories: true)
    let specs: [(String, Int)] = [("16x16", 16), ("16x16@2x", 32), ("32x32", 32), ("32x32@2x", 64),
                                  ("128x128", 128), ("128x128@2x", 256), ("256x256", 256),
                                  ("256x256@2x", 512), ("512x512", 512), ("512x512@2x", 1024)]
    for (name, px) in specs {
        guard let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: px, pixelsHigh: px,
                                         bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
                                         isPlanar: false, colorSpaceName: .deviceRGB,
                                         bytesPerRow: 0, bitsPerPixel: 0) else { continue }
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
        drawIcon(NSRect(x: 0, y: 0, width: px, height: px))
        NSGraphicsContext.restoreGraphicsState()
        if let data = rep.representation(using: .png, properties: [:]) {
            try? data.write(to: URL(fileURLWithPath: dir + "/icon_" + name + ".png"))
        }
    }
}

let logPath = NSHomeDirectory() + "/Library/Logs/highhxapp.log"
func jlog(_ s: String) {
    let line = "[app] " + s + "\n"
    if let h = FileHandle(forWritingAtPath: logPath), let d = line.data(using: .utf8) {
        h.seekToEndOfFile()
        h.write(d)
        h.closeFile()
    }
}

let keyNames: [Int: String] = [
    0: "A", 1: "S", 2: "D", 3: "F", 4: "H", 5: "G", 6: "Z", 7: "X", 8: "C", 9: "V", 11: "B", 12: "Q", 13: "W",
    14: "E", 15: "R", 16: "Y", 17: "T", 31: "O", 32: "U", 34: "I", 35: "P", 37: "L", 38: "J", 40: "K", 45: "N",
    46: "M", 49: "Space", 18: "1", 19: "2", 20: "3", 21: "4", 23: "5", 22: "6", 26: "7", 28: "8", 25: "9", 29: "0"
]

func shortcutName(_ key: Int, _ mods: Int) -> String {
    var s = ""
    if mods & 1 != 0 { s += "\u{2303}" }
    if mods & 2 != 0 { s += "\u{2325}" }
    if mods & 8 != 0 { s += "\u{21E7}" }
    if mods & 4 != 0 { s += "\u{2318}" }
    return s + (keyNames[key] ?? "?")
}

final class QuickPanel: NSPanel {
    override var canBecomeKey: Bool { return true }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var web: WKWebView!
    var launcherPanel: QuickPanel?
    var screenshotPanel: NSPanel?
    var quickPanel: QuickPanel!
    var quickWeb: WKWebView!
    var menuProfiles:[String:[[String:String]]] = [:]
    var menuMeters:[String:String] = [:]
    var statusItem: NSStatusItem!
    var quickItem: NSMenuItem!
    var server: Process?
    var retries = 0
    var quickRetries = 0
    let port = 48217
    // secret that lets only this app's windows talk to the local notes server (new on every launch)
    let token = UUID().uuidString + UUID().uuidString

    // shortcut settings
    var hkKey = 38          // J
    var hkMods = 3          // ctrl + option
    var hkStatus: Int32 = -1
    var fallbackOn = false
    var macroApps = Set<String>()
    var networkPolicy:AnyObject?
    var studioAudio:AnyObject?
    let abbreviations=Abbreviations()
    let clipboardSession = ClipboardSession()
    let inputs = InputBindings()
    var monitor: Any?
    var lastFire = Date(timeIntervalSince1970: 0)
    let voice = VoiceRecorder()
    let windowLock = WorkspaceWindowLock()
    let distribution=DistributionUpdates()
    var pendingRoute:String?
    var pendingNoteLink: String?
    var workspaceLoaded = false

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.setActivationPolicy(.regular)
        if let p = Bundle.main.path(forResource: "AppIcon", ofType: "icns"), let img = NSImage(contentsOfFile: p) {
            NSApp.applicationIconImage = img
        } else {
            NSApp.applicationIconImage = NSImage(size: NSSize(width: 512, height: 512), flipped: false) { r in
                drawIcon(r)
                return true
            }
        }
        let d = UserDefaults.standard
        if d.object(forKey: "hkKey") != nil { hkKey = d.integer(forKey: "hkKey") }
        if d.object(forKey: "hkMods") != nil { hkMods = d.integer(forKey: "hkMods") }
        fallbackOn = d.bool(forKey: "hkFallback")

        NSWorkspace.shared.notificationCenter.addObserver(self, selector: #selector(macroActivated(_:)),
            name:NSWorkspace.didActivateApplicationNotification,object:nil)
        buildMenu()
        startServer()
        buildWindow()
        buildQuickPanel()
        buildStatusItem()
        load()
        loadQuick()
        NotificationCenter.default.addObserver(self, selector: #selector(hotkeyFired), name: Notification.Name("JotQuick"), object: nil)
        applyHotkey()
        NotificationCenter.default.addObserver(self, selector: #selector(openLauncher), name: Notification.Name("HighhLauncher"), object: nil)
        clipboardSession.notify = { [weak self] data in
            guard let self else { return }
            self.statusItem.button?.appearsDisabled = false
            self.statusItem.button?.toolTip = self.clipboardSession.monitoring ? "Clipboard monitoring on" : "HIGHHXAPP"
            self.statusItem.button?.image = NSImage(systemSymbolName:self.clipboardSession.monitoring ? "clipboard.fill" : "square.and.pencil",accessibilityDescription:self.statusItem.button?.toolTip)
            self.callJS("__highhClipboard",data)
        }
        NotificationCenter.default.addObserver(self, selector:#selector(openClipboard), name:Notification.Name("HighhClipboard"),object:nil)
        let clipID = EventHotKeyID(signature:OSType(0x4A4F5421),id:3)
        RegisterEventHotKey(9,carbonMods(6),clipID,GetApplicationEventTarget(),0,&clipboardKey)
        let launcherID = EventHotKeyID(signature: OSType(0x4A4F5421), id: 2)
        let result = RegisterEventHotKey(40, carbonMods(6), launcherID, GetApplicationEventTarget(), 0, &launcherKey)
        if result != noErr { jlog("Launcher shortcut unavailable: \(result)") }
        updateMonitor()
        NSApp.activate(ignoringOtherApps: true)
    }

    // closing the window keeps highhxapp running so the shortcut keeps working (Cmd+Q quits)
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { return false }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if !flag { showMain() }
        return true
    }

    func applicationWillTerminate(_ notification: Notification) { inputs.stop(); server?.terminate() }

    // ───────── server ─────────
    func startServer() {
        // stop any leftover server from an older copy of the app
        let k = Process()
        k.executableURL = URL(fileURLWithPath: "/usr/bin/pkill")
        k.arguments = ["-f", "highhxapp.app/Contents/Resources/server.py"]
        do { try k.run(); k.waitUntilExit() } catch {}
        Thread.sleep(forTimeInterval: 0.15)

        let res = Bundle.main.resourcePath ?? "."
        var py = "/usr/bin/python3"
        #if arch(arm64)
        let bundledPy = res + "/python-arm64/bin/python3"
        #else
        let bundledPy = res + "/python-x86_64/bin/python3"
        #endif
        if FileManager.default.isExecutableFile(atPath: bundledPy) {
            py = bundledPy   // the downloadable app carries its own Python
        } else if let s = try? String(contentsOfFile: res + "/python.txt", encoding: .utf8) {
            let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
            if FileManager.default.isExecutableFile(atPath: t) { py = t }
        }
        let p = Process()
        p.executableURL = URL(fileURLWithPath: py)
        p.arguments = [res + "/server.py", "--serve", "--port", String(port),
                       "--parent", String(ProcessInfo.processInfo.processIdentifier)]
        var env = ProcessInfo.processInfo.environment
        env["JOT_TOKEN"] = token
        env["HIGHHX_NATIVE_UPDATER"]=distribution.mode
        p.environment = env
        FileManager.default.createFile(atPath: logPath, contents: nil)
        if let h = FileHandle(forWritingAtPath: logPath) {
            p.standardOutput = h
            p.standardError = h
        }
        do { try p.run(); server = p } catch { jlog("could not start server: \(error)") }
    }

    // ───────── windows ─────────
    func makeConfig() -> WKWebViewConfiguration {
        let cfg = WKWebViewConfiguration()
        cfg.userContentController.add(self, name: "jot")
        cfg.mediaTypesRequiringUserActionForPlayback = []
        return cfg
    }

    func buildWindow() {
        web = WKWebView(frame: .zero, configuration: makeConfig())
        web.navigationDelegate = self
        web.uiDelegate = self
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1100, height: 720),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.delegate=self
        window.title = "highhxapp"
        window.isReleasedWhenClosed = false
        window.contentView = web
        window.minSize = NSSize(width: 700, height: 440)
        window.center()
        window.setFrameAutosaveName("JotMain2")
        window.makeKeyAndOrderFront(nil)
    }

    func load() {
        web.load(URLRequest(url: URL(string: "http://127.0.0.1:\(port)/?jt=\(token)")!))
    }

    func loadQuick() {
        quickWeb.load(URLRequest(url: URL(string: "http://127.0.0.1:\(port)/quick?jt=\(token)")!))
    }

    // the server needs a moment to start: retry until it answers
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        if webView !== web {
            quickRetries += 1
            if quickRetries < 60 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { self.loadQuick() } }
            return
        }
        retries += 1
        if retries < 75 {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { self.load() }
        } else {
            webView.loadHTMLString("<body style='font:15px -apple-system;padding:40px'>highhxapp could not start its notes server.<br>See ~/Library/Logs/highhxapp.log</body>", baseURL: nil)
        }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard webView === web, webView.url?.path == "/" else { return }
        workspaceLoaded = true
        callJS("__distribution",["mode":distribution.mode])
        if let route=pendingRoute {pendingRoute=nil;callJS("__highhxRoute",["route":route])}
        receiveShares()
        if let path = pendingNoteLink {
            pendingNoteLink = nil
            callJS("__highhxOpenNote", ["path": path])
        }
    }

    func applicationDidBecomeActive(_ notification: Notification) { receiveShares() }

    func shareDirectory() -> URL? {
        guard let group = Bundle.main.object(forInfoDictionaryKey: "HIGHHXShareGroup") as? String else { return nil }
        return FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group)?
            .appendingPathComponent("ShareInbox", isDirectory: true)
    }

    func receiveShares() {
        guard workspaceLoaded, !windowLock.locked, let directory = shareDirectory() else { return }
        let fileManager = FileManager.default
        guard fileManager.fileExists(atPath: directory.path) else { return }
        do {
            let files = try fileManager.contentsOfDirectory(at: directory,
                includingPropertiesForKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey],
                options: [.skipsHiddenFiles])
            for file in files.sorted(by: { $0.lastPathComponent < $1.lastPathComponent }).prefix(64) {
                let id = file.deletingPathExtension().lastPathComponent
                let metadata = try file.resourceValues(forKeys: [.isRegularFileKey, .isSymbolicLinkKey, .fileSizeKey])
                guard file.pathExtension == "json", UUID(uuidString: id) != nil,
                      metadata.isRegularFile == true, metadata.isSymbolicLink == false,
                      let size = metadata.fileSize, size <= 4 * 1024 * 1024 else { continue }
                let payload = try JSONDecoder().decode([String: String].self, from: Data(contentsOf: file))
                if payload["id"] == id, let text = payload["text"] {
                    callJS("__highhxReceiveShare", ["id": id, "text": text])
                }
            }
        } catch { NSLog("HIGHHXAPP share inbox: %@", error.localizedDescription) }
    }

    func application(_ application: NSApplication, open urls: [URL]) {
        for url in urls where url.scheme == "highhxapp" {
            handleDeepLink(url, action: url.host ?? "")
        }
    }

    func application(_ application: NSApplication, continue userActivity: NSUserActivity,
                     restorationHandler: @escaping ([NSUserActivityRestoring]) -> Void) -> Bool {
        guard userActivity.activityType == NSUserActivityTypeBrowsingWeb, let url = userActivity.webpageURL,
              url.scheme == "https",
              let allowed = Bundle.main.object(forInfoDictionaryKey: "HIGHHXAssociatedDomain") as? String,
              url.host == allowed, url.path == "/notes/open" else { return false }
        handleDeepLink(url, action: "open")
        return true
    }

    private func handleDeepLink(_ url: URL, action: String) {
        if windowLock.locked { showMain(); return }
        if action=="workspace" {
            let route=String(url.path.dropFirst())
            guard route.range(of:"^[a-z0-9-]{1,80}$",options:.regularExpression) != nil else {return}
            if workspaceLoaded {callJS("__highhxRoute",["route":route])}else{pendingRoute=route}
            if window != nil {showMain()}
            return
        }
        if action == "quick", quickPanel != nil { showQuick(); return }
        guard action == "open",
              let path = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems?.first(where: { $0.name == "path" })?.value,
              !path.hasPrefix("/"), !path.contains("\\"), !path.contains("\0"), path.count <= 1024,
              path.lowercased().hasSuffix(".md"),
              !path.split(separator: "/").contains(where: { $0.hasPrefix(".") || $0.hasPrefix("_") }) else { return }
        if workspaceLoaded { callJS("__highhxOpenNote", ["path": path]) }
        else { pendingNoteLink = path }
        if window != nil { showMain() }
    }

    @objc func lockWorkspaceWindow() {
        if #available(macOS 13.0,*) { (studioAudio as? StudioAudio)?.stop() }
        web.evaluateJavaScript("window.__studioLock?.()")
        abbreviations.stop()
        WindowLayouts.shared.stop()
        clipboardSession.stop()
        detachLauncher()
        quickPanel?.orderOut(nil)
        screenshotPanel?.close()
        screenshotPanel = nil
        windowLock.lock(window: window, web: web)
    }

    func webView(_ webView: WKWebView, decidePolicyFor navigationResponse: WKNavigationResponse,
                 decisionHandler: @escaping (WKNavigationResponsePolicy)->Void) {
        if #available(macOS 11.3,*),webView === web, let response=navigationResponse.response as? HTTPURLResponse,
           response.url?.host=="127.0.0.1",response.url?.port==port,
           response.value(forHTTPHeaderField:"Content-Disposition")?.lowercased().hasPrefix("attachment")==true {
            decisionHandler(.download)
        } else {decisionHandler(.allow)}
    }

    // links to websites open in the normal browser, not inside highhxapp
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        if let u = navigationAction.request.url {
            if #available(macOS 11.3,*),webView === web,navigationAction.shouldPerformDownload,
               navigationAction.sourceFrame.isMainFrame,!windowLock.locked,
               navigationAction.sourceFrame.securityOrigin.host=="127.0.0.1",
               navigationAction.sourceFrame.securityOrigin.port==port,
               (u.scheme=="blob" || (u.host=="127.0.0.1" && u.port==port)) {
                decisionHandler(.download);return
            }
            let scheme = u.scheme ?? ""
            let local = (u.host == "127.0.0.1" || u.host == "localhost")
            if scheme == "mailto" || ((scheme == "http" || scheme == "https") && !local) {
                NSWorkspace.shared.open(u)
                decisionHandler(.cancel)
                return
            }
        }
        decisionHandler(.allow)
    }

    // window.open / target=_blank
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let u = navigationAction.request.url { NSWorkspace.shared.open(u) }
        return nil
    }

    // the "Attach" button / file inputs
    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let p = NSOpenPanel()
        p.allowsMultipleSelection = parameters.allowsMultipleSelection
        p.canChooseDirectories = false
        p.canChooseFiles = true
        p.begin { r in completionHandler(r == .OK ? p.urls : nil) }
    }

    // lets the page use the microphone (macOS 12+); recording itself is done natively
    @available(macOS 12.0, *)
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let local = origin.host == "127.0.0.1" && origin.port == port && origin.protocol == "http" && frame.isMainFrame
        decisionHandler(local && !windowLock.locked ? .prompt : .deny)
    }

    @objc func macroActivated(_ notification: Notification) {
        if !windowLock.locked, let app=notification.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication { WindowLayouts.shared.activate(app) }
        if menuProfiles.count > 1 { applyMenuProfile() }
        guard !windowLock.locked, !macroApps.isEmpty,
              let app = notification.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication,
              let id = app.bundleIdentifier, macroApps.contains(id) else { return }
        callJS("__highhActivate",["app":id])
    }

    func detachLauncher() {
        guard let panel = launcherPanel else { return }
        launcherPanel = nil
        panel.orderOut(nil)
        panel.contentView = nil
        window.contentView = web
    }

    @objc func openClipboard() {
        guard !windowLock.locked else { return }
        let app = NSWorkspace.shared.frontmostApplication
        clipboardSession.target = app?.processIdentifier == ProcessInfo.processInfo.processIdentifier ? nil : app
        showMain()
        web.evaluateJavaScript("openClipboardShelf()")
        clipboardSession.update()
    }

    @objc func openLauncher() {
        guard workspaceLoaded, !windowLock.locked else { showMain(); return }
        if !window.isVisible || window.isMiniaturized {
            if launcherPanel == nil {
                let panel = QuickPanel(contentRect: NSRect(x: 0, y: 0, width: 740, height: 600),
                                       styleMask: [.borderless, .nonactivatingPanel], backing: .buffered, defer: false)
                panel.level = .floating
                panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
                panel.isReleasedWhenClosed = false
                panel.hasShadow = true
                panel.center()
                window.contentView = nil
                panel.contentView = web
                launcherPanel = panel
            }
            launcherPanel?.makeKeyAndOrderFront(nil)
            launcherPanel?.makeFirstResponder(web)
        } else {
            showMain()
        }
        web.evaluateJavaScript("workspaceShell.openPalette()") { [weak self] _, error in
            if error != nil { self?.detachLauncher() }
        }
    }

    @objc func showMain() {
        detachLauncher()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    @objc func openSettings() {
        showMain()
        web.evaluateJavaScript("window.openSettings && window.openSettings()", completionHandler: nil)
    }

    @objc func showNotesFolder() {
        NSWorkspace.shared.open(URL(fileURLWithPath: NSHomeDirectory() + "/Notes"))
    }

    @objc func showLog() {
        NSWorkspace.shared.open(URL(fileURLWithPath: logPath))
    }

    func buildQuickPanel() {
        quickWeb = WKWebView(frame: .zero, configuration: makeConfig())
        quickWeb.navigationDelegate = self
        let rect = NSRect(x: 0, y: 0, width: 580, height: 96)
        let box = NSView(frame: rect)
        box.wantsLayer = true
        box.layer?.cornerRadius = 14
        box.layer?.masksToBounds = true
        quickWeb.frame = box.bounds
        quickWeb.autoresizingMask = [.width, .height]
        box.addSubview(quickWeb)
        quickPanel = QuickPanel(contentRect: rect, styleMask: [.borderless, .nonactivatingPanel],
                                backing: .buffered, defer: false)
        quickPanel.contentView = box
        quickPanel.isFloatingPanel = true
        quickPanel.level = .floating
        quickPanel.isOpaque = false
        quickPanel.backgroundColor = .clear
        quickPanel.hasShadow = true
        quickPanel.hidesOnDeactivate = false
        quickPanel.isReleasedWhenClosed = false
        quickPanel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        quickPanel.delegate = self
    }

    // ───────── global shortcut ─────────
    @objc func hotkeyFired() {
        let now = Date()
        if now.timeIntervalSince(lastFire) < 0.35 { return }
        lastFire = now
        showQuick()
        web.evaluateJavaScript("window.__hotkeyFired && window.__hotkeyFired()", completionHandler: nil)
    }

    func applyHotkey() {
        hkStatus = registerGlobalHotKey(keyCode: hkKey, mods: hkMods)
        jlog("shortcut " + shortcutName(hkKey, hkMods) + " register status \(hkStatus)")
        quickItem?.title = "Quick Idea…   (" + shortcutName(hkKey, hkMods) + ")"
        pushHotkey()
    }

    func updateMonitor() {
        if let m = monitor {
            NSEvent.removeMonitor(m)
            monitor = nil
        }
        if !fallbackOn { pushHotkey(); return }
        _ = accessibilityTrusted(prompt: true)
        monitor = NSEvent.addGlobalMonitorForEvents(matching: .keyDown) { [weak self] e in
            guard let s = self else { return }
            let f = e.modifierFlags.intersection(.deviceIndependentFlagsMask)
            var bits = 0
            if f.contains(.control) { bits |= 1 }
            if f.contains(.option) { bits |= 2 }
            if f.contains(.command) { bits |= 4 }
            if f.contains(.shift) { bits |= 8 }
            if Int(e.keyCode) == s.hkKey && bits == s.hkMods { s.hotkeyFired() }
        }
        pushHotkey()
    }

    func pushHotkey() {
        guard web != nil else { return }
        var err = ""
        if hkStatus == -9878 { err = "another app already uses this shortcut" }
        else if hkStatus != 0 { err = "macOS error \(hkStatus)" }
        let obj: [String: Any] = ["key": hkKey, "mods": hkMods, "ok": hkStatus == 0, "err": err,
                                  "fallback": fallbackOn, "trusted": fallbackOn ? accessibilityTrusted(prompt: false) : false]
        if let data = try? JSONSerialization.data(withJSONObject: obj), let js = String(data: data, encoding: .utf8) {
            web.evaluateJavaScript("window.__hotkey && window.__hotkey(\(js))", completionHandler: nil)
        }
    }

    func callJS(_ fn: String, _ obj: [String: Any]) {
        if let data = try? JSONSerialization.data(withJSONObject: obj), let js = String(data: data, encoding: .utf8) {
            web.evaluateJavaScript("window.\(fn) && window.\(fn)(\(js))", completionHandler: nil)
        }
    }

    // pops up over whatever app you are in
    @objc func showQuick() {
        if windowLock.locked { showMain(); return }
        let mouse = NSEvent.mouseLocation
        let screen = NSScreen.screens.first(where: { NSMouseInRect(mouse, $0.frame, false) }) ?? NSScreen.main
        if let f = screen?.visibleFrame {
            let w = quickPanel.frame.width
            let h = quickPanel.frame.height
            quickPanel.setFrameOrigin(NSPoint(x: f.midX - w / 2, y: f.maxY - f.height * 0.28 - h))
        }
        quickPanel.makeKeyAndOrderFront(nil)
        quickPanel.makeFirstResponder(quickWeb)
        quickWeb.evaluateJavaScript("window.reset && window.reset()", completionHandler: nil)
    }

    func windowWillClose(_ notification:Notification) {
        guard notification.object as? NSWindow === window else {return}
        if #available(macOS 13.0,*) { (studioAudio as? StudioAudio)?.stop() }
        web.evaluateJavaScript("window.__studioLock?.()")
    }
    func webView(_ webView:WKWebView,didStartProvisionalNavigation navigation:WKNavigation!) {
        guard webView === web else {return}
        if #available(macOS 13.0,*) { (studioAudio as? StudioAudio)?.stop() }
        clipboardSession.stop()
        abbreviations.stop()
        WindowLayouts.shared.stop()
        inputs.stop()
        focusTitle=""
        applyMenuProfile()
    }
    func windowDidResignKey(_ notification: Notification) {
        if let w = notification.object as? NSWindow, w === quickPanel { quickPanel.orderOut(nil) }
    }

    // messages from the pages
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let origin = message.frameInfo.securityOrigin
        guard !windowLock.locked, message.frameInfo.isMainFrame, origin.host == "127.0.0.1",
              origin.port == port, origin.protocol == "http" else { return }
        if message.webView === quickWeb {
            quickPanel.orderOut(nil)
            web.evaluateJavaScript("window.loadTree && window.loadTree()", completionHandler: nil)
            return
        }
        guard let d = message.body as? [String: Any], let t = d["type"] as? String else { return }
        let ud = UserDefaults.standard
        switch t {
        case "launcherWindow":
            showMain()
            guard let operation = d["operation"] as? String, let area = window.screen?.visibleFrame else { break }
            switch operation {
            case "left", "right":
                let x = operation == "left" ? area.minX : area.midX
                window.setFrame(NSRect(x:x, y:area.minY, width:area.width/2, height:area.height), display:true)
            case "center": window.center()
            case "zoom": window.zoom(nil)
            case "minimize": window.miniaturize(nil)
            case "fullscreen": window.toggleFullScreen(nil)
            default: break
            }
        case "checkUpdates": distribution.check()
        case "networkPolicy":
            if #available(macOS 11.0,*) {
                let policy=(networkPolicy as? NetworkPolicyController) ?? NetworkPolicyController()
                networkPolicy=policy
                policy.report = { [weak self] text,bundled in
                    DispatchQueue.main.async { self?.callJS("__networkPolicy",["message":text,"bundled":bundled]) }
                }
                policy.selectedApplication = { [weak self] identifier in
                    self?.callJS("__networkApplication",["identifier":identifier])
                }
                policy.perform(d)
            }
        case "focusTick": focusTick(d)
        case "printMarkdown":
            if #available(macOS 11.0,*) {
                let info=NSPrintInfo.shared.copy() as! NSPrintInfo
                info.horizontalPagination = .fit
                let operation=web.printOperation(with:info)
                operation.runModal(for:window,delegate:nil,didRun:nil,contextInfo:nil)
            }
        case "studioAudio":
            if #available(macOS 13.0,*) {
                let audio=(studioAudio as? StudioAudio) ?? StudioAudio()
                studioAudio=audio
                audio.send = { [weak self] event in
                    guard let self,!self.windowLock.locked else {return}
                    self.callJS("__studioAudio",event)
                }
                if d["action"] as? String == "start" {
                    let prompt=NSAlert()
                    prompt.messageText="Capture system or selected application audio?"
                    prompt.informativeText="ScreenCaptureKit requires Screen & System Audio Recording permission. Stop in Audio Studio."
                    prompt.addButton(withTitle:"Capture");prompt.addButton(withTitle:"Cancel")
                    if prompt.runModal() == .alertFirstButtonReturn && !windowLock.locked {audio.begin(d["bundle"] as? String ?? "")}
                    else {callJS("__studioAudio",["error":"Cancelled."])}
                } else {audio.stop()}
            } else {callJS("__studioAudio",["error":"Requires macOS 13 or newer."])}
        case "abbreviations":
            abbreviations.notify = { [weak self] value in self?.callJS("__highhExpansion",value) }
            if let rules=d["rules"] as? [[String:String]],!rules.isEmpty { abbreviations.start(rules) }
            else { abbreviations.stop() }
        case "windowLayouts": WindowLayouts.shared.open()
        case "clipboardSession":
            switch d["action"] as? String {
            case "start":
                clipboardSession.start(d["allow"] as? [String] ?? [],d["deny"] as? [String] ?? [])
            case "stop": clipboardSession.stop()
            case "read": clipboardSession.read(manual:true)
            case "saveText":
                guard let token=d["token"] as? String, UUID(uuidString:token) != nil else {break}
                if let text=ClipboardSession.shareableText() {
                    callJS("__highhSaveClipboard",["token":token,"text":text])
                } else {
                    callJS("__highhSaveClipboard",["token":token,"error":"Clipboard content is private, unavailable or exceeds 20,000 characters."])
                }
            case "copy": clipboardSession.copy(d["id"] as? String ?? "")
            case "paste":
                guard let app = clipboardSession.target, !app.isTerminated, let bundle = app.bundleIdentifier,
                      let text = d["text"] as? String, text.count <= 60000 else { break }
                guard accessibilityTrusted(prompt:true) else { clipboardSession.update("Allow Accessibility to paste.");break }
                let board = NSPasteboard.general
                board.clearContents()
                guard board.setString(text,forType:.string) else { clipboardSession.update("Clipboard write failed.");break }
                app.activate(options:[.activateIgnoringOtherApps])
                DispatchQueue.main.asyncAfter(deadline:.now()+0.35) {
                    guard !self.windowLock.locked, app.isActive, board.string(forType:.string) == text else { return }
                    do { try macroInput(kind:"key",target:bundle,value:"paste") }
                    catch { self.clipboardSession.update(error.localizedDescription) }
                }
            default: clipboardSession.update()
            }
        case "macroWatch":
            macroApps = Set((d["apps"] as? [String] ?? []).prefix(100))
        case "macroInput":
            guard let id = d["id"] as? String, let target = d["target"] as? String,
                  let kind = d["kind"] as? String, let value = d["value"] as? String else { break }
            do {
                try macroInput(kind:kind,target:target,value:value)
                callJS("__highhMacroResult",["id":id])
            } catch {
                callJS("__highhMacroResult",["id":id,"error":error.localizedDescription])
            }
        case "statusProfiles":
            menuProfiles = d["profiles"] as? [String:[[String:String]]] ?? [:]
            applyMenuProfile()
        case "statusReadings":
            menuMeters = d["values"] as? [String:String] ?? [:]
            applyMenuProfile()
        case "discoverStatusItems":
            discoverMenuItems()
        case "inputProfile":
            inputs.allowed = { [weak self] in self?.windowLock.locked == false }
            inputs.fire = { [weak self] id, app in
                self?.callJS("__highhInput", ["id":id, "app":app])
            }
            callJS("__highhInputState", inputs.apply(d["rules"] as? [[String:Any]] ?? []))
        case "inputPermission":
            callJS("__highhInputPermission", ["accessibility":accessibilityTrusted(prompt:true)])
        case "inputSnap":
            guard let side = d["side"] as? String, WindowLayouts.presets.contains(side),
                  let app = d["app"] as? String else { break }
            if let error = snapFrontWindow(side, expected:app) { callJS("__highhInputError",["message":error]) }
        case "launcherEnd":
            detachLauncher()
        case "launcherMain":
            showMain()
        case "getHotkey":
            pushHotkey()
        case "setHotkey":
            if let k = d["key"] as? NSNumber, let m = d["mods"] as? NSNumber {
                hkKey = k.intValue
                hkMods = m.intValue
                ud.set(hkKey, forKey: "hkKey")
                ud.set(hkMods, forKey: "hkMods")
                applyHotkey()
            }
        case "setFallback":
            if let on = d["on"] as? Bool {
                fallbackOn = on
                ud.set(on, forKey: "hkFallback")
                updateMonitor()
            }
        case "recStart":
            voice.start(dir: NSHomeDirectory() + "/Notes/_assets") { err in
                if let e = err { self.callJS("__rec", ["state": "error", "msg": e]) }
                else { self.callJS("__rec", ["state": "started"]) }
            }
        case "recStop":
            let discard = (d["discard"] as? Bool) ?? false
            let wantText = (d["transcribe"] as? Bool) ?? true
            let lang = (d["lang"] as? String) ?? "en-IN"
            let name = voice.stop(discard: discard)
            if discard { break }
            guard let n = name else { callJS("__voice", ["error": "Nothing was recorded."]); break }
            if !wantText { callJS("__voice", ["name": n]); break }
            transcribeFile(NSHomeDirectory() + "/Notes/_assets/" + n, lang) { text, err in
                var o: [String: Any] = ["name": n]
                if let t = text { o["text"] = t }
                if let e = err { o["error"] = e }
                self.callJS("__voice", o)
            }
        case "pinScreenshot", "shareScreenshot":
            guard let encoded = d["png"] as? String, encoded.utf8.count <= 30_000_000,
                  let bytes = Data(base64Encoded: encoded), let image = NSImage(data: bytes),
                  image.size.width > 0, image.size.height > 0 else { break }
            if t == "shareScreenshot" {
                let picker = NSSharingServicePicker(items: [image])
                picker.show(relativeTo: NSRect(x: web.bounds.midX, y: web.bounds.midY, width: 1, height: 1),
                            of: web, preferredEdge: .minY)
                break
            }
            screenshotPanel?.close()
            let scale = min(1.0, 520 / image.size.width, 420 / image.size.height)
            let size = NSSize(width: image.size.width * scale, height: image.size.height * scale)
            let panel = NSPanel(contentRect: NSRect(origin: .zero, size: size),
                                styleMask: [.titled, .closable, .resizable, .nonactivatingPanel],
                                backing: .buffered, defer: false)
            panel.isReleasedWhenClosed = false
            panel.title = "Pinned screenshot"
            panel.level = .floating
            panel.hidesOnDeactivate = false
            panel.isMovableByWindowBackground = true
            let preview = NSImageView(image: image)
            preview.imageScaling = .scaleProportionallyUpOrDown
            panel.contentView = preview
            panel.center()
            panel.orderFrontRegardless()
            screenshotPanel = panel
        case "shareMarkdown":
            guard let content = d["content"] as? String, !content.isEmpty, content.utf8.count <= 1024 * 1024 else { break }
            let picker = NSSharingServicePicker(items: [content])
            picker.show(relativeTo: NSRect(x: web.bounds.midX, y: web.bounds.midY, width: 1, height: 1),
                        of: web, preferredEdge: .minY)
        case "shareImported":
            guard let id = d["id"] as? String, UUID(uuidString: id) != nil, let directory = shareDirectory() else { break }
            do { try FileManager.default.removeItem(at: directory.appendingPathComponent(id + ".json")) }
            catch { NSLog("HIGHHXAPP share acknowledgement: %@", error.localizedDescription) }
        case "lockWorkspace":
            lockWorkspaceWindow()
        case "toggleFullscreen":
            window?.toggleFullScreen(nil)
        case "showQuick":
            showQuick()
        default:
            break
        }
    }

    // ───────── menu bar ─────────
    @objc func statusTool(_ sender: NSMenuItem) {
        guard !windowLock.locked, let id = sender.representedObject as? String else { showMain(); return }
        if id == "command-center" { openLauncher(); return }
        showMain()
        callJS("__highhMenuTool",["id":id])
    }

    var focusTitle=""
    private var lastFocusError=""
    private func focusTick(_ data:[String:Any]) {
        focusTitle=String((data["title"] as? String ?? "").prefix(18))
        applyMenuProfile()
        guard !focusTitle.isEmpty, !windowLock.locked,let app=NSWorkspace.shared.frontmostApplication,
              let bundle=app.bundleIdentifier,app.activationPolicy == .regular,
              app.processIdentifier != ProcessInfo.processInfo.processIdentifier,
              !["com.apple.finder","com.apple.systempreferences","com.apple.loginwindow"].contains(bundle) else {return}
        let apps=data["apps"] as? [String] ?? [],sites=data["sites"] as? [String] ?? []
        func warning(_ message:String){
            if lastFocusError != message {callJS("__focusWarning",["message":message]);lastFocusError=message}
        }
        var hide = !apps.isEmpty && (apps.contains(bundle) != (data["allowApps"] as? Bool == true))
        if !hide && !sites.isEmpty && ["com.apple.Safari","com.google.Chrome"].contains(bundle) {
            let script=bundle=="com.apple.Safari" ? "tell application id \"com.apple.Safari\" to get URL of current tab of front window" :
                "tell application id \"com.google.Chrome\" to get URL of active tab of front window"
            var failure:NSDictionary?
            guard let address=NSAppleScript(source:script)?.executeAndReturnError(&failure).stringValue else {
                warning("Cannot read the active browser tab. Check Automation permission and the open window.");return
            }
            if let domain=URL(string:address)?.host?.lowercased() {
                hide=sites.contains(where:{domain==$0 || domain.hasSuffix("."+$0)}) != (data["allowSites"] as? Bool == true)
            }
        }
        if hide && app.isActive {
            if !app.hide(){warning("macOS declined to hide the active application.")}
            else {lastFocusError=""}
        }
    }
    func applyMenuProfile() {
        guard let menu = statusItem?.menu else { return }
        let front = NSWorkspace.shared.frontmostApplication?.bundleIdentifier ?? ""
        let key = menuProfiles[front] == nil ? "*" : front
        let rows = menuProfiles[key] ?? []
        for item in menu.items where item.tag == 7231 { menu.removeItem(item) }
        var position = 0
        var pinned:[String] = focusTitle.isEmpty ? [] : [focusTitle]
        let more = NSMenu(title:"More")
        for row in rows.prefix(24) {
            guard let title = row["title"], let id = row["id"] else { continue }
            let widget = id.hasPrefix("meter:")
            let name = widget ? (menuMeters[id] ?? (title+" …")) : title
            let entry = NSMenuItem(title:name,action:widget ? nil : #selector(statusTool(_:)),keyEquivalent:"")
            entry.target = self
            entry.representedObject = id
            entry.tag = 7231
            if widget && row["group"] == "always" { pinned.append(name) }
            if row["group"] == "more" { more.addItem(entry) }
            else { menu.insertItem(entry,at:position);position += 1 }
        }
        if more.items.count > 0 {
            let section = NSMenuItem(title:"More tools and widgets", action:nil,keyEquivalent:"")
            section.submenu = more
            section.tag = 7231
            menu.insertItem(section,at:position)
        }
        statusItem.length = pinned.isEmpty ? NSStatusItem.squareLength : NSStatusItem.variableLength
        statusItem.button?.imagePosition = pinned.isEmpty ? .imageOnly : .imageLeading
        statusItem.button?.title = pinned.joined(separator:"  ")
    }

    func discoverMenuItems() {
        guard accessibilityTrusted(prompt:false) else {
            callJS("__highhExtras",["error":"Review Accessibility permission before discovery."])
            return
        }
        let apps = NSWorkspace.shared.runningApplications
        DispatchQueue.global(qos:.utility).async {
            var labels = Set<String>()
            for app in apps {
                let ax = AXUIElementCreateApplication(app.processIdentifier)
                AXUIElementSetMessagingTimeout(ax,0.15)
                var extras: CFTypeRef?
                guard AXUIElementCopyAttributeValue(ax,kAXExtrasMenuBarAttribute as CFString,&extras) == .success,
                      let extras, CFGetTypeID(extras) == AXUIElementGetTypeID() else { continue }
                var raw: CFTypeRef?
                guard AXUIElementCopyAttributeValue(extras as! AXUIElement,kAXChildrenAttribute as CFString,&raw) == .success,
                      let children = raw as? [AXUIElement] else { continue }
                for child in children.prefix(40) {
                    var name: CFTypeRef?
                    AXUIElementCopyAttributeValue(child,kAXDescriptionAttribute as CFString,&name)
                    labels.insert((app.localizedName ?? "App")+" · "+((name as? String) ?? "Menu item"))
                }
            }
            let items = labels.sorted()
            DispatchQueue.main.async {
                if !self.windowLock.locked { self.callJS("__highhExtras",["items":items]) }
            }
        }
    }

    func buildStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        if let b = statusItem.button {
            if let img = NSImage(systemSymbolName: "square.and.pencil", accessibilityDescription: "highhxapp") {
                b.image = img
            } else {
                b.title = "J"
            }
        }
        let m = NSMenu()
        let find = m.addItem(withTitle:"Search tools…   ⌘⌥K", action:#selector(openLauncher), keyEquivalent:"")
        find.target = self
        quickItem = m.addItem(withTitle: "Quick Idea…   (" + shortcutName(hkKey, hkMods) + ")", action: #selector(showQuick), keyEquivalent: "")
        quickItem.target = self
        let o = m.addItem(withTitle: "Open highhxapp", action: #selector(showMain), keyEquivalent: "")
        o.target = self
        let s = m.addItem(withTitle: "Settings…", action: #selector(openSettings), keyEquivalent: "")
        s.target = self
        m.addItem(NSMenuItem.separator())
        let l = m.addItem(withTitle: "Open at Login", action: #selector(toggleLogin(_:)), keyEquivalent: "")
        l.target = self
        l.state = loginItemEnabled() ? .on : .off
        m.addItem(NSMenuItem.separator())
        m.addItem(withTitle: "Quit highhxapp", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")
        statusItem.menu = m
    }

    @objc func toggleLogin(_ sender: NSMenuItem) {
        setLoginItem(!loginItemEnabled())
        sender.state = loginItemEnabled() ? .on : .off
    }

    func buildMenu() {
        let main = NSMenu()

        let appItem = NSMenuItem()
        main.addItem(appItem)
        let appMenu = NSMenu()
        appItem.submenu = appMenu
        distribution.install(appMenu)
        appMenu.addItem(withTitle: "About highhxapp", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        let st = appMenu.addItem(withTitle: "Settings…", action: #selector(openSettings), keyEquivalent: ",")
        st.target = self
        let lock = appMenu.addItem(withTitle: "Lock Window with Touch ID…", action: #selector(lockWorkspaceWindow), keyEquivalent: "")
        lock.target = self
        appMenu.addItem(NSMenuItem.separator())
        let nf = appMenu.addItem(withTitle: "Show Notes Folder", action: #selector(showNotesFolder), keyEquivalent: "")
        nf.target = self
        let lg = appMenu.addItem(withTitle: "Show Log", action: #selector(showLog), keyEquivalent: "")
        lg.target = self
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Hide highhxapp", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Quit highhxapp", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")

        let editItem = NSMenuItem()
        main.addItem(editItem)
        let edit = NSMenu(title: "Edit")
        editItem.submenu = edit
        edit.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        let redo = edit.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "z")
        redo.keyEquivalentModifierMask = [.command, .shift]
        edit.addItem(NSMenuItem.separator())
        edit.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        edit.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        edit.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        edit.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")

        let viewItem = NSMenuItem()
        main.addItem(viewItem)
        let view = NSMenu(title: "View")
        viewItem.submenu = view
        let fs = view.addItem(withTitle: "Toggle Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fs.keyEquivalentModifierMask = [.command, .control]

        let winItem = NSMenuItem()
        main.addItem(winItem)
        let win = NSMenu(title: "Window")
        winItem.submenu = win
        win.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        win.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        win.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.windowsMenu = win
        NSApp.mainMenu = main
    }
}

let argv = CommandLine.arguments
if argv.count >= 3 && argv[1] == "--make-icon" {
    writeIconset(argv[2])
    exit(0)
}
let application = NSApplication.shared
let appDelegate = AppDelegate()
application.delegate = appDelegate
application.run()

@available(macOS 11.3,*)
extension AppDelegate: WKDownloadDelegate {
    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate=self
    }
    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate=self
    }
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse,
                  suggestedFilename: String, completionHandler: @escaping (URL?)->Void) {
        guard !windowLock.locked else {completionHandler(nil);return}
        let panel=NSSavePanel()
        panel.nameFieldStringValue=URL(fileURLWithPath:suggestedFilename).lastPathComponent
        panel.message="Choose a new filename for this export."
        panel.canCreateDirectories=true
        guard panel.runModal() == .OK,let url=panel.url,!windowLock.locked else {completionHandler(nil);return}
        guard (try? FileManager.default.attributesOfItem(atPath:url.path))==nil else {
            completionHandler(nil)
            callJS("toastDownload",["message":"Choose an unused filename. The existing file was preserved."])
            return
        }
        completionHandler(url)
    }
    func download(_ download:WKDownload,didFailWithError error:Error,resumeData:Data?){
        if (error as NSError).code != NSURLErrorCancelled {callJS("toastDownload",["message":error.localizedDescription])}
    }
    func downloadDidFinish(_ download: WKDownload) {
        callJS("toastDownload",["message":"Export saved."])
    }
}
