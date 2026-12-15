import Carbon
import ServiceManagement
import ApplicationServices

// Global shortcut through Carbon: works from any app and needs no permission.
var jotHotKeyRef: EventHotKeyRef? = nil
var jotHandlerInstalled = false
var launcherKey: EventHotKeyRef?

func carbonMods(_ m: Int) -> UInt32 {
    var r: UInt32 = 0
    if m & 1 != 0 { r |= UInt32(controlKey) }
    if m & 2 != 0 { r |= UInt32(optionKey) }
    if m & 4 != 0 { r |= UInt32(cmdKey) }
    if m & 8 != 0 { r |= UInt32(shiftKey) }
    return r
}

// returns 0 (noErr) when the shortcut is registered, otherwise the macOS error code
func registerGlobalHotKey(keyCode: Int, mods: Int) -> Int32 {
    if !jotHandlerInstalled {
        var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        InstallEventHandler(GetApplicationEventTarget(), { (_, event, _) -> OSStatus in
            var key = EventHotKeyID(signature: 0, id: 0)
            guard GetEventParameter(event, EventParamName(kEventParamDirectObject),
                                    EventParamType(typeEventHotKeyID), nil,
                                    MemoryLayout<EventHotKeyID>.size, nil, &key) == noErr,
                  key.signature == OSType(0x4A4F5421) else { return OSStatus(eventNotHandledErr) }
            let notice = key.id == 3 ? "HighhClipboard" : key.id == 2 ? "HighhLauncher" : "JotQuick"
            NotificationCenter.default.post(name: Notification.Name(notice), object: nil)
            return noErr
        }, 1, &spec, nil, nil)
        jotHandlerInstalled = true
    }
    if let r = jotHotKeyRef {
        UnregisterEventHotKey(r)
        jotHotKeyRef = nil
    }
    var ref: EventHotKeyRef? = nil
    let hkID = EventHotKeyID(signature: OSType(0x4A4F5421), id: 1)
    let st = RegisterEventHotKey(UInt32(keyCode), carbonMods(mods), hkID, GetApplicationEventTarget(), 0, &ref)
    if st == noErr { jotHotKeyRef = ref }
    return Int32(st)
}

func accessibilityTrusted(prompt: Bool) -> Bool {
    let key = kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String
    return AXIsProcessTrustedWithOptions([key: prompt] as CFDictionary)
}

func loginItemEnabled() -> Bool {
    if #available(macOS 13.0, *) { return SMAppService.mainApp.status == .enabled }
    return false
}

func setLoginItem(_ on: Bool) {
    if #available(macOS 13.0, *) {
        do {
            if on { try SMAppService.mainApp.register() } else { try SMAppService.mainApp.unregister() }
        } catch {}
    }
}

import LocalAuthentication
import WebKit

final class WorkspaceWindowLock {
    private let cover = NSView()
    private let button = NSButton(title: "Unlock with Touch ID", target: nil, action: nil)
    private let message = NSTextField(labelWithString: "HIGHHXAPP window is locked")
    private(set) var locked = false
    private var context: LAContext?

    func lock(window: NSWindow, web: WKWebView) {
        guard !locked, let root = window.contentView else { return }
        let probe = LAContext()
        var failure: NSError?
        guard probe.canEvaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, error: &failure),
              probe.biometryType == .touchID else {
            let alert = NSAlert()
            alert.messageText = "Touch ID is unavailable"
            alert.informativeText = failure?.localizedDescription ?? "Set up Touch ID in System Settings."
            alert.beginSheetModal(for: window)
            return
        }
        locked = true
        cover.wantsLayer = true
        cover.layer?.backgroundColor = NSColor.windowBackgroundColor.cgColor
        let stack = NSStackView(views: [message, button])
        stack.orientation = .vertical
        stack.spacing = 16
        stack.alignment = .centerX
        message.font = .systemFont(ofSize: 18, weight: .semibold)
        message.maximumNumberOfLines = 3
        message.alignment = .center
        button.target = self
        button.action = #selector(unlock)
        button.bezelStyle = .rounded
        button.keyEquivalent = "\r"
        cover.subviews.forEach { $0.removeFromSuperview() }
        cover.addSubview(stack)
        cover.translatesAutoresizingMaskIntoConstraints = false
        stack.translatesAutoresizingMaskIntoConstraints = false
        // The window's content view is the existing web view.
        root.addSubview(cover, positioned: .above, relativeTo: nil)
        NSLayoutConstraint.activate([
            cover.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            cover.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            cover.topAnchor.constraint(equalTo: root.topAnchor),
            cover.bottomAnchor.constraint(equalTo: root.bottomAnchor),
            stack.centerXAnchor.constraint(equalTo: cover.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: cover.centerYAnchor),
            stack.widthAnchor.constraint(lessThanOrEqualTo: cover.widthAnchor, multiplier: 0.85)
        ])
        window.makeFirstResponder(button)
        workspace = window
        workspaceWeb = web
    }

    private weak var workspace: NSWindow?
    private weak var workspaceWeb: WKWebView?

    @objc private func unlock() {
        guard locked, context == nil else { return }
        let request = LAContext()
        context = request
        button.isEnabled = false
        request.evaluatePolicy(.deviceOwnerAuthenticationWithBiometrics, localizedReason: "Unlock the HIGHHXAPP workspace window") { [weak self] ok, failure in
            DispatchQueue.main.async {
                guard let self else { return }
                self.context = nil
                self.button.isEnabled = true
                if !ok {
                    self.message.stringValue = failure?.localizedDescription ?? "Touch ID authentication did not complete."
                    return
                }
                self.locked = false
                self.cover.removeFromSuperview()
                self.message.stringValue = "HIGHHXAPP window is locked"
                self.workspace?.makeFirstResponder(self.workspaceWeb)
            }
        }
    }
}

// Observe only opted-in gestures and modified shortcut chords. No typed text leaves AppKit.
final class InputBindings {
    private var local: Any?
    private var global: Any?
    private var partial: [String: (Int, TimeInterval, String)] = [:]
    private var rules: [[String:Any]] = []
    private var lastGesture: TimeInterval = 0
    private var rotation: CGFloat = 0
    private var zoom: CGFloat = 0
    var allowed: () -> Bool = { false }
    var fire: ((String, String) -> Void)?

    func stop() {
        if let value = local { NSEvent.removeMonitor(value) }
        if let value = global { NSEvent.removeMonitor(value) }
        local = nil
        global = nil
        rules = []
        partial.removeAll()
        rotation = 0
        zoom = 0
    }

    func apply(_ profile: [[String:Any]]) -> [String:Any] {
        stop()
        let trusted = accessibilityTrusted(prompt: false)
        guard !profile.isEmpty else {
            return ["local":false, "global":false, "accessibility":trusted]
        }
        rules = Array(profile.prefix(80))
        var mask: NSEvent.EventTypeMask = [.swipe, .magnify, .rotate, .otherMouseDown]
        let shortcuts = rules.contains { rule in
            (rule["sequence"] as? [String] ?? []).contains { $0.hasPrefix("chord-") }
        }
        if shortcuts { mask.insert(.keyDown) }
        local = NSEvent.addLocalMonitorForEvents(matching: mask) { [weak self] event in
            self?.handle(event)
            return event
        }
        if rules.contains(where: { ($0["scope"] as? String) != "local" }) {
            if !trusted { mask.remove(.keyDown) }
            global = NSEvent.addGlobalMonitorForEvents(matching: mask) { [weak self] event in self?.handle(event) }
        }
        return ["local":local != nil, "global":global != nil, "accessibility":trusted]
    }

    private func handle(_ event: NSEvent) {
        guard allowed(), let current = NSWorkspace.shared.frontmostApplication,
              let appID = current.bundleIdentifier else { partial.removeAll(); return }
        let code: String
        switch event.type {
        case .otherMouseDown:
            guard (2...8).contains(event.buttonNumber) else { return }
            code = "mouse-\(event.buttonNumber)"
        case .swipe:
            guard event.deltaX != 0 || event.deltaY != 0 else { return }
            code = abs(event.deltaX) > abs(event.deltaY)
                ? (event.deltaX > 0 ? "swipe-left" : "swipe-right")
                : (event.deltaY > 0 ? "swipe-up" : "swipe-down")
        case .rotate, .magnify:
            if event.phase.contains(.began) { zoom = 0; rotation = 0 }
            if event.type == .magnify { zoom += event.magnification }
            else { rotation += CGFloat(event.rotation) }
            guard event.phase.contains(.ended), event.timestamp-lastGesture > 0.3 else { return }
            if abs(zoom) >= 0.18 { code = zoom > 0 ? "expand" : "pinch" }
            else if abs(rotation) > 18 { code = rotation > 0 ? "rotate-left" : "rotate-right" }
            else { return }
            lastGesture = event.timestamp
        case .keyDown:
            guard !event.isARepeat, event.modifierFlags.intersection([.command,.option,.control,.shift]) == [.control,.option,.shift],
                  (18...29).contains(event.keyCode) else { return }
            code = "chord-\(event.keyCode)"
        default: return
        }
        for rule in rules {
            guard let id = rule["id"] as? String, let sequence = rule["sequence"] as? [String],
                  !sequence.isEmpty, sequence.count <= 4, let scope = rule["scope"] as? String,
                  scope == "global" || (scope == "local" && current.processIdentifier == ProcessInfo.processInfo.processIdentifier)
                    || (scope == "app" && appID == rule["app"] as? String) else { continue }
            var position = 0
            if let saved = partial[id], saved.2 == appID, event.timestamp-saved.1 < 1.5 { position = saved.0 }
            if code == sequence[position] { position += 1 }
            else { position = code == sequence[0] ? 1 : 0 }
            if position == sequence.count {
                partial.removeValue(forKey:id)
                fire?(id,appID)
            } else { partial[id] = (position,event.timestamp,appID) }
        }
    }
}

// AX access is requested only from an explicit permission control.
final class WindowLayouts: NSObject {
    static let shared = WindowLayouts()
    static let presets = ["left","right","top","bottom","top left","top right","bottom left","bottom right","first third","middle third","last third","center","maximize","restore","next display"]
    var target: NSRunningApplication?
    private var undo = [(AXUIElement,CGRect)]()
    private var monitor: Any?
    private var drag: (NSRunningApplication,AXUIElement,CGRect)?
    private let panel = NSPanel(contentRect:NSRect(x:0,y:0,width:412,height:360),styleMask:[.titled,.closable,.utilityWindow,.nonactivatingPanel],backing:.buffered,defer:false)
    private let status = NSTextField(wrappingLabelWithString:"")
    private let name = NSTextField(string:"Desk")
    private let saved = NSPopUpButton()
    private let fields = ["0","0","800","600"].map { NSTextField(string:$0) }
    private let edge = NSButton(checkboxWithTitle:"Snap dragged windows at edges while open",target:nil,action:nil)
    private var layouts: [String:[String:String]] {
        get { UserDefaults.standard.dictionary(forKey:"windowLayouts1") as? [String:[String:String]] ?? [:] }
        set { UserDefaults.standard.set(newValue,forKey:"windowLayouts1"); refresh() }
    }
    func activate(_ app:NSRunningApplication) {
        if app.activationPolicy == .regular && app.processIdentifier != ProcessInfo.processInfo.processIdentifier {
            target=app
            if panel.isVisible { describe() }
        }
    }
    private func describe() {
        panel.title="Layouts · " + (target?.localizedName ?? "Switch to a target app")
        if let app=target, let (_,frame)=read(app) {
            let area=screen(frame)
            for (field,value) in zip(fields,[frame.minX-area.minX,frame.minY-area.minY,frame.width,frame.height]) { field.integerValue=Int(value.rounded()) }
        }
    }
    private func read(_ app:NSRunningApplication) -> (AXUIElement,CGRect)? {
        guard !app.isTerminated, accessibilityTrusted(prompt:false) else { return nil }
        let ax=AXUIElementCreateApplication(app.processIdentifier)
        AXUIElementSetMessagingTimeout(ax,0.25)
        var raw:CFTypeRef?
        guard AXUIElementCopyAttributeValue(ax,kAXFocusedWindowAttribute as CFString,&raw) == .success,
              let raw,CFGetTypeID(raw)==AXUIElementGetTypeID() else { return nil }
        let win=raw as! AXUIElement
        var p:CFTypeRef?,s:CFTypeRef?,frame=CGRect.zero
        guard AXUIElementCopyAttributeValue(win,kAXPositionAttribute as CFString,&p) == .success,
              AXUIElementCopyAttributeValue(win,kAXSizeAttribute as CFString,&s) == .success,
              let p,let s,CFGetTypeID(p)==AXValueGetTypeID(),CFGetTypeID(s)==AXValueGetTypeID(),
              AXValueGetValue(p as! AXValue,.cgPoint,&frame.origin),
              AXValueGetValue(s as! AXValue,.cgSize,&frame.size), !frame.isEmpty else { return nil }
        return (win,frame)
    }
    private var screens:[CGRect] {
        let top=NSScreen.screens.first?.frame.maxY ?? 0
        return NSScreen.screens.map { screen in
            var r=screen.visibleFrame
            r.origin.y=top-r.maxY
            return r
        }
    }
    private func screen(_ frame:CGRect)->CGRect {
        func area(_ r:CGRect)->CGFloat { let a=r.intersection(frame); return a.width*a.height }
        return screens.max { area($0)<area($1) } ?? frame
    }
    private func write(_ win:AXUIElement,_ frame:CGRect)->Bool {
        var rect=frame
        guard let point=AXValueCreate(.cgPoint,&rect.origin),let size=AXValueCreate(.cgSize,&rect.size) else { return false }
        let pos=kAXPositionAttribute as CFString,dim=kAXSizeAttribute as CFString
        guard AXUIElementSetAttributeValue(win,pos,point) == .success,
              AXUIElementSetAttributeValue(win,dim,size) == .success else { return false }
        return AXUIElementSetAttributeValue(win,pos,point) == .success
    }
    func apply(_ app:NSRunningApplication,_ action:String, rect:CGRect?=nil, display:CGRect?=nil)->String? {
        guard let (win,old)=read(app) else { return "No accessible focused window. Check Accessibility permission." }
        var a=display ?? screen(old)
        var r=a
        let index=undo.firstIndex { CFEqual($0.0,win) }
        switch action {
        case "restore":
            guard let i=index else { return "No previous frame for this window." }
            r=undo[i].1; a=screen(r)
        case "saved":
            guard let rect,!rect.isEmpty,!rect.isInfinite else { return "Invalid saved layout." }
            r=rect; a=screen(r)
        case "custom":
            let f=fields.map { CGFloat($0.doubleValue) }
            guard f.allSatisfy({$0.isFinite}),f[2]>=100,f[3]>=60 else { return "Enter a width ≥100 and height ≥60." }
            r=CGRect(x:a.minX+f[0],y:a.minY+f[1],width:f[2],height:f[3])
        case "center": r=CGRect(x:a.midX-old.width/2,y:a.midY-old.height/2,width:old.width,height:old.height)
        case "next display":
            let all=screens
            guard all.count>1,let i=all.firstIndex(of:a) else { return "Connect another display first." }
            let next=all[(i+1)%all.count]
            r=old.offsetBy(dx:next.minX-a.minX,dy:next.minY-a.minY); a=next
        case "first third","middle third","last third":
            r.size.width=a.width/3
            r.origin.x += action=="middle third" ? r.width : action=="last third" ? 2*r.width : 0
        default:
            guard Self.presets.contains(action) else { return "Unknown preset." }
            if action.contains("left") || action.contains("right") { r.size.width/=2 }
            if action.contains("top") || action.contains("bottom") { r.size.height/=2 }
            if action.contains("bottom") { r.origin.y=a.midY }
            if action.contains("right") { r.origin.x=a.midX }
        }
        r.size.width=min(a.width,r.width);r.size.height=min(a.height,r.height)
        r.origin.x=max(a.minX,min(a.maxX-r.width,r.minX))
        r.origin.y=max(a.minY,min(a.maxY-r.height,r.minY))
        guard write(win,r),let (after,actual)=read(app),CFEqual(after,win),
              abs(actual.width-r.width)<3,abs(actual.height-r.height)<3,
              abs(actual.minX-r.minX)<3,abs(actual.minY-r.minY)<3 else {
            return write(win,old) ? "Window rejected the layout. Requested previous frame." : "Window rejected layout and rollback."
        }
        if action=="restore",let i=index { undo.remove(at:i) }
        else if index==nil { undo.append((win,old)); if undo.count>100 { undo.removeFirst() } }
        return nil
    }
    private func refresh() { saved.removeAllItems(); saved.addItems(withTitles:layouts.keys.sorted()) }
    @objc private func press(_ sender:NSButton) {
        let action=sender.title.lowercased()
        if action=="restore desk" || action=="delete desk" {
            guard let key=saved.titleOfSelectedItem,let desk=layouts[key] else { status.stringValue="Choose a saved desk.";return }
            if action=="delete desk" { layouts.removeValue(forKey:key);return }
            var failures=[String]()
            for (id,frame) in desk {
                let apps=NSRunningApplication.runningApplications(withBundleIdentifier:id)
                if apps.count != 1 || apply(apps[0],"saved",rect:NSRectFromString(frame)) != nil { failures.append(id) }
            }
            status.stringValue=failures.isEmpty ? "Restored "+key : "Skipped or rejected: "+failures.joined(separator:", ")
            return
        }
        guard let app=target,let id=app.bundleIdentifier else { status.stringValue="Focus another application first.";return }
        if action=="save app" {
            let key=name.stringValue.trimmingCharacters(in:.whitespacesAndNewlines)
            guard !key.isEmpty,let (_,frame)=read(app) else {status.stringValue="Name the desk and select a movable window.";return}
            var desk=layouts[key] ?? [:];desk[id]=NSStringFromRect(frame);layouts[key]=desk
            saved.selectItem(withTitle:key);status.stringValue="Saved "+id+" in "+key
        } else { status.stringValue=apply(app,action) ?? "Applied "+action;describe() }
    }
    @objc private func toggle() {
        if let monitor { NSEvent.removeMonitor(monitor);self.monitor=nil }
        drag=nil
        guard edge.state == .on else {return}
        monitor=NSEvent.addGlobalMonitorForEvents(matching:[.leftMouseDown,.leftMouseUp]) { [weak self] e in
            guard let self, let app=NSWorkspace.shared.frontmostApplication else {return}
            if e.type == .leftMouseDown {
                self.drag=nil
                if let (win,r)=self.read(app),let p=e.cgEvent?.location,r.contains(p),p.y-r.minY<38 { self.drag=(app,win,r) }
                return
            }
            defer { self.drag=nil }
            guard let (source,win,start)=self.drag,source==app,let (current,end)=self.read(app),
                  CFEqual(win,current),end.origin != start.origin,end.size==start.size,
                  let point=e.cgEvent?.location,let a=self.screens.first(where:{$0.insetBy(dx:-2,dy:-2).contains(point)}) else {return}
            let side=point.x<=a.minX+8 ? "left" : point.x>=a.maxX-8 ? "right" : point.y<=a.minY+8 ? "top" : point.y>=a.maxY-8 ? "bottom" : ""
            if !side.isEmpty { self.status.stringValue=self.apply(app,side,display:a) ?? "Snapped "+side }
        }
        if monitor==nil {edge.state = .off;status.stringValue="Mouse monitoring unavailable."}
    }
    func stop() { edge.state = .off;toggle();panel.orderOut(nil) }
    func open() {
        guard accessibilityTrusted(prompt:true) else {return}
        if panel.contentView?.subviews.isEmpty == true {
            panel.isReleasedWhenClosed=false;panel.isFloatingPanel=true;panel.hidesOnDeactivate=false
            panel.collectionBehavior=[.canJoinAllSpaces,.fullScreenAuxiliary]
            let stack=NSStackView();stack.orientation = .vertical;stack.spacing=9
            func button(_ title:String)->NSButton { NSButton(title:title.capitalized,target:self,action:#selector(press(_:))) }
            for i in stride(from:0,to:15,by:3) { stack.addArrangedSubview(NSStackView(views:Self.presets[i..<i+3].map(button))) }
            stack.addArrangedSubview(NSTextField(labelWithString:"Display offsets X, Y and width, height in points"))
            fields.forEach { $0.widthAnchor.constraint(equalToConstant:60).isActive=true }
            stack.addArrangedSubview(NSStackView(views:fields+[button("custom")]))
            edge.target=self;edge.action=#selector(toggle);stack.addArrangedSubview(edge)
            name.widthAnchor.constraint(equalToConstant:170).isActive=true
            saved.widthAnchor.constraint(equalToConstant:130).isActive=true
            stack.addArrangedSubview(NSStackView(views:[name,button("save app")]))
            stack.addArrangedSubview(NSStackView(views:[saved,button("restore desk"),button("delete desk")]))
            status.preferredMaxLayoutWidth=390;stack.addArrangedSubview(status)
            panel.contentView=stack;panel.setContentSize(NSSize(width:430,height:395));panel.center()
            NotificationCenter.default.addObserver(forName:NSWindow.willCloseNotification,object:panel,queue:.main){ [weak self] _ in self?.stop() }
        }
        refresh();describe();panel.orderFrontRegardless()
    }
}
func snapFrontWindow(_ side:String,expected:String)->String? {
    guard let app=NSWorkspace.shared.frontmostApplication,app.bundleIdentifier==expected else {return "Active application changed."}
    return WindowLayouts.shared.apply(app,side)
}

func macroInput(kind: String, target: String, value: String) throws {
    func failure(_ reason: String) -> NSError {
        NSError(domain:"HIGHHXAPP",code:1,userInfo:[NSLocalizedDescriptionKey:reason])
    }
    guard accessibilityTrusted(prompt:false) else { throw failure("Allow Accessibility before playback.") }
    let approved = target == "@self" ? Bundle.main.bundleIdentifier : target
    guard let app = NSWorkspace.shared.frontmostApplication, app.bundleIdentifier == approved else {
        throw failure("The requested application must be in front.")
    }
    if kind == "key" {
        let keys: [String:CGKeyCode] = ["copy":8,"paste":9,"undo":6,"save":1,"select all":0,"find":3,"new":45]
        guard let code = keys[value],
              let down = CGEvent(keyboardEventSource:nil,virtualKey:code,keyDown:true),
              let up = CGEvent(keyboardEventSource:nil,virtualKey:code,keyDown:false) else {
            throw failure("Choose copy, paste, undo, save, select all, find or new.")
        }
        down.flags = .maskCommand
        up.flags = .maskCommand
        down.postToPid(app.processIdentifier)
        up.postToPid(app.processIdentifier)
    } else if kind == "click" {
        let coords = value.split(separator:",")
        guard coords.count == 2, let x = Int(coords[0]), let y = Int(coords[1]),
              let primary = NSScreen.screens.first else { throw failure("Enter x,y in screen points.") }
        let point = CGPoint(x:x,y:y)
        guard NSScreen.screens.contains(where: { $0.frame.contains(CGPoint(x:point.x,y:primary.frame.maxY-point.y)) }) else {
            throw failure("Point is outside all displays.")
        }
        var control: AXUIElement?
        var pid: pid_t = 0
        guard AXUIElementCopyElementAtPosition(AXUIElementCreateSystemWide(),Float(x),Float(y),&control) == .success,
              let control, AXUIElementGetPid(control,&pid) == .success, pid == app.processIdentifier,
              let down = CGEvent(mouseEventSource:nil,mouseType:.leftMouseDown,mouseCursorPosition:point,mouseButton:.left),
              let up = CGEvent(mouseEventSource:nil,mouseType:.leftMouseUp,mouseCursorPosition:point,mouseButton:.left) else {
            throw failure("The point is not inside the approved application.")
        }
        down.postToPid(pid)
        up.postToPid(pid)
    } else { throw failure("Unsupported macro input.") }
}

var clipboardKey: EventHotKeyRef?

final class ClipboardSession {
    struct Entry {
        let id = UUID().uuidString
        let kind: String
        let value: String
        let data: Data
        let expires = Date().addingTimeInterval(600)
    }
    private var items = [Entry]()
    private var timer: Timer?
    private var sources = Set<String>()
    private var excluded = Set<String>()
    private var last = -1
    private var source = ""
    private var expiry: Timer?
    var target: NSRunningApplication?
    var notify: (([String:Any]) -> Void)?
    var monitoring: Bool { timer != nil }

    func update(_ message:String = "") {
        items.removeAll { $0.expires <= Date() }
        let rows:[[String:Any]] = items.map { item in
            var result:[String:Any] = ["id":item.id,"kind":item.kind,"text":item.value,
                                        "expires":item.expires.timeIntervalSince1970]
            if item.kind == "image", let image = NSImage(data:item.data),image.size.width>0,image.size.height>0 {
                let size = NSSize(width:160, height:100)
                let thumbnail = NSImage(size:size)
                let scale = min(size.width/image.size.width,size.height/image.size.height)
                thumbnail.lockFocus()
                image.draw(in:NSRect(x:0,y:0,width:image.size.width*scale,height:image.size.height*scale))
                thumbnail.unlockFocus()
                if let tiff = thumbnail.tiffRepresentation, let rep = NSBitmapImageRep(data:tiff) {
                    result["preview"] = rep.representation(using:.png,properties:[:])?.base64EncodedString()
                }
            }
            return result
        }
        notify?(["items":rows,"enabled":monitoring,"message":message,"shortcut":clipboardKey != nil,
                 "target":target?.localizedName ?? ""])
        expiry?.invalidate()
        if let first = items.last {
            expiry = Timer.scheduledTimer(withTimeInterval:max(0.1,first.expires.timeIntervalSinceNow),repeats:false) {
                [weak self] _ in self?.update()
            }
        }
    }

    func stop() {
        timer?.invalidate()
        timer = nil
        sources.removeAll()
        items.removeAll()
        target = nil
        update("Session cleared.")
    }

    func start(_ allow: [String], _ deny: [String]) {
        stop()
        sources = Set(allow).subtracting(deny)
        excluded = Set(deny)
        guard !sources.isEmpty else { update("Choose an allowed application.");return }
        last = NSPasteboard.general.changeCount
        source = ""
        timer = Timer.scheduledTimer(withTimeInterval:0.8,repeats:true) { [weak self] _ in
            guard let self else { return }
            let app = NSWorkspace.shared.frontmostApplication?.bundleIdentifier ?? ""
            defer { self.source = app }
            let count = NSPasteboard.general.changeCount
            guard count != self.last else { return }
            self.last = count
            guard self.source == app, self.sources.contains(app), !self.excluded.contains(app),
                  !app.lowercased().contains("password"), !app.lowercased().contains("keychain"),
                  !app.lowercased().contains("bitwarden") else { return }
            self.read(manual:false)
        }
        update("Monitoring selected applications.")
    }

    private static func restricted(_ types:[NSPasteboard.PasteboardType])->Bool {
        let privateTypes:Set<String>=["org.nspasteboard.ConcealedType","org.nspasteboard.TransientType",
                                     "org.nspasteboard.AutoGeneratedType","com.agilebits.onepassword"]
        return types.contains {privateTypes.contains($0.rawValue)}
    }

    static func shareableText()->String? {
        let board=NSPasteboard.general
        let version=board.changeCount
        guard let types=board.types,!restricted(types),let text=board.string(forType:.string),
              text.utf16.count<=20000,board.changeCount==version else {return nil}
        return text
    }

    func read(manual:Bool) {
        let board = NSPasteboard.general
        let count = board.changeCount
        let types = board.types ?? []
        guard !Self.restricted(types) else {
            if manual { update("Private clipboard content was skipped.") }
            return
        }
        var label = "", kind = "text", bytes = Data()
        if types.contains(.fileURL), let urls = board.readObjects(forClasses:[NSURL.self],
                options:[.urlReadingFileURLsOnly:true]) as? [URL], !urls.isEmpty, urls.count<=100 {
            kind = "file"
            let paths = urls.map { $0.path }
            label = paths.joined(separator:"\n")
            bytes = (try? JSONEncoder().encode(paths)) ?? Data()
        } else if let image = board.data(forType:.png) ?? board.data(forType:.tiff) {
            guard image.count <= 6_000_000 else { if manual { update("Image exceeds 6 MB.") };return }
            kind = "image"
            bytes = image
            label = "Image · \(image.count / 1024) KB"
        } else if let plain = board.string(forType:.string), !plain.isEmpty, plain.count<=20000 {
            label = plain
            if manual, let rtf = board.data(forType:.rtf), rtf.count<1_000_000 {
                bytes = rtf
                kind = "rich text"
            }
        } else { if manual { update("No supported clipboard content.") };return }
        guard count == board.changeCount else { return }
        let sensitive = #"(?i)(?:\b(?:password|secret|token|passwd|api[_ -]?key)\s*[:=]|\bbearer\s+|BEGIN .*PRIVATE KEY|(?:ghp_|github_pat_|sk-|AKIA|eyJ)[\w-]{10,}|^\d{4,8}$|^(?=\S{10,}$)(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w])\S+$)"#
        guard label.range(of:sensitive,options:.regularExpression) == nil else {
            if manual { update("Possible credential excluded.") }
            return
        }
        items.removeAll { $0.kind == kind && $0.value == label && $0.data == bytes }
        items.insert(Entry(kind:kind,value:label,data:bytes),at:0)
        while items.count>40 || items.reduce(0,{$0 + $1.data.count})>24_000_000 { items.removeLast() }
        update("Captured in memory.")
    }

    func copy(_ id:String) {
        guard let item = items.first(where:{$0.id == id && $0.expires>Date()}) else { update("Expired.");return }
        let board = NSPasteboard.general
        var ok = false
        if item.kind == "file" {
            guard let paths = try? JSONDecoder().decode([String].self,from:item.data),
                  paths.allSatisfy({FileManager.default.fileExists(atPath:$0)}) else { update("A copied file moved.");return }
            board.clearContents()
            ok = board.writeObjects(paths.map { NSURL(fileURLWithPath:$0) })
        } else if item.kind == "image" {
            guard let image = NSImage(data:item.data) else { update("Unreadable image.");return }
            board.clearContents()
            ok = board.writeObjects([image])
        } else {
            board.clearContents()
            ok = board.setString(item.value,forType:.string)
            if item.kind == "rich text" { ok = board.setData(item.data,forType:.rtf) && ok }
        }
        last = board.changeCount
        update(ok ? "Copied." : "Clipboard write failed.")
    }
}

// Only inspect the short suffix preceding a completed space in an accessible editor.
final class Abbreviations {
    private var monitor:Any?
    private var busy=false
    var notify:(([String:Any])->Void)?
    func stop() {
        if let monitor { NSEvent.removeMonitor(monitor) }
        monitor=nil
        notify?(["active":false])
    }
    func start(_ rules:[[String:String]]) {
        stop()
        guard accessibilityTrusted(prompt:true),!rules.isEmpty else {return}
        monitor=NSEvent.addGlobalMonitorForEvents(matching:.keyUp) { [weak self] e in
            guard e.keyCode==49,e.modifierFlags.intersection([.command,.option,.control]).isEmpty else {return}
            self?.expand(rules)
        }
        notify?(["active":monitor != nil])
    }
    private func field(_ app:NSRunningApplication)->(AXUIElement,CFRange)? {
        guard app==NSWorkspace.shared.frontmostApplication,!IsSecureEventInputEnabled() else {return nil}
        func attr(_ el:AXUIElement,_ key:String)->CFTypeRef? {
            var value:CFTypeRef?
            guard AXUIElementCopyAttributeValue(el,key as CFString,&value) == .success else {return nil}
            return value
        }
        let target=AXUIElementCreateApplication(app.processIdentifier)
        AXUIElementSetMessagingTimeout(target,0.15)
        guard let element=attr(target,kAXFocusedUIElementAttribute),CFGetTypeID(element)==AXUIElementGetTypeID() else {return nil}
        let editor=element as! AXUIElement
        var range=CFRange()
        guard let role=attr(editor,kAXRoleAttribute) as? String,[kAXTextFieldRole,kAXTextAreaRole,kAXComboBoxRole].contains(role),
              (attr(editor,kAXSubroleAttribute) as? String) != kAXSecureTextFieldSubrole,
              attr(editor,"AXProtectedContent") as? Bool != true,
              let raw=attr(editor,kAXSelectedTextRangeAttribute),CFGetTypeID(raw)==AXValueGetTypeID(),
              AXValueGetValue(raw as! AXValue,.cfRange,&range),range.length==0,range.location>1 else {return nil}
        return (editor,range)
    }
    private func suffix(_ editor:AXUIElement,_ caret:CFRange)->String? {
        let count=min(66,caret.location)
        var range=CFRange(location:caret.location-count,length:count),raw:CFTypeRef?
        guard let arg=AXValueCreate(.cfRange,&range),
            AXUIElementCopyParameterizedAttributeValue(editor,kAXStringForRangeParameterizedAttribute as CFString,arg,&raw) == .success else {return nil}
        return raw as? String
    }
    private func expand(_ rules:[[String:String]]) {
        guard !busy,let app=NSWorkspace.shared.frontmostApplication,let (editor,caret)=field(app),
              let tail=suffix(editor,caret),tail.hasSuffix(" "),
              let token=tail.dropLast().split(whereSeparator:{$0.isWhitespace}).last,
              tail.hasSuffix(String(token)+" "),
              let rule=rules.first(where:{ $0["trigger"]==String(token) && ($0["app"]=="" || $0["app"]==app.bundleIdentifier) }),
              let template=rule["text"],let id=rule["id"] else {return}
        busy=true; defer {busy=false}
        var output="",cursor:Int?,answers=[String:String]()
        let source=template as NSString
        guard let pattern=try? NSRegularExpression(pattern:"[{][{](date|time|cursor|clipboard|ask:[^}]+)[}][}]") else {return}
        var offset=0
        for m in pattern.matches(in:template,range:NSRange(location:0,length:source.length)) {
            output+=source.substring(with:NSRange(location:offset,length:m.range.location-offset))
            offset=NSMaxRange(m.range)
            let key=source.substring(with:m.range(at:1))
            switch key {
            case "date": output+=DateFormatter.localizedString(from:Date(),dateStyle:.short,timeStyle:.none)
            case "time": output+=DateFormatter.localizedString(from:Date(),dateStyle:.none,timeStyle:.short)
            case "cursor": cursor=output.utf16.count
            default:
                if let prior=answers[key] {output+=prior;continue}
                let alert=NSAlert(),entry=NSTextField(frame:NSRect(x:0,y:0,width:270,height:24))
                let clip=key=="clipboard"
                alert.messageText=clip ? "Insert current clipboard text into "+(app.localizedName ?? "editor")+"?" : String(key.dropFirst(4))
                if !clip {alert.accessoryView=entry;alert.window.initialFirstResponder=entry}
                alert.addButton(withTitle:"Insert");alert.addButton(withTitle:"Cancel")
                guard alert.runModal() == .alertFirstButtonReturn,monitor != nil else {return}
                let value=clip ? ClipboardSession.shareableText() : entry.stringValue
                guard let value,value.utf16.count<=20000 else {return}
                answers[key]=value;output+=value
            }
        }
        output+=source.substring(from:offset)
        guard let (current,pos)=field(app),CFEqual(editor,current),pos.location==caret.location,suffix(editor,pos)==tail else {return}
        let length=token.utf16.count+1
        var range=CFRange(location:caret.location-length,length:length)
        func select(_ value:CFRange)->Bool {
            var copy=value
            guard let ax=AXValueCreate(.cfRange,&copy) else {return false}
            return AXUIElementSetAttributeValue(editor,kAXSelectedTextRangeAttribute as CFString,ax) == .success
        }
        guard select(range) else {return}
        var check:CFTypeRef?
        guard AXUIElementCopyAttributeValue(editor,kAXSelectedTextAttribute as CFString,&check) == .success,
              check as? String == String(token)+" ",
              AXUIElementSetAttributeValue(editor,kAXSelectedTextAttribute as CFString,output as CFString) == .success else { _=select(caret);return }
        range.location+=cursor ?? output.utf16.count;range.length=0
        _=select(range)
        notify?(["active":true,"used":id])
    }
}

import ScreenCaptureKit
import AVFoundation

@available(macOS 13.0,*)
final class StudioAudio: NSObject, SCStreamOutput, SCStreamDelegate {
    private var stream:SCStream?
    private var generation=0
    private var packet=Data()
    var send:(([String:Any])->Void)?
    private let queue=DispatchQueue(label:"app.highhx.audio")
    func stop(){
        generation+=1
        let old=stream;stream=nil
        old?.stopCapture(completionHandler:nil)
        queue.async {self.packet.removeAll()}
    }
    func begin(_ bundle:String){
        stop()
        let current=generation
        Task { @MainActor in
            do {
                let content=try await SCShareableContent.excludingDesktopWindows(true,onScreenWindowsOnly:false)
                guard current==generation else {return}
                let apps=content.applications.filter{$0.bundleIdentifier==bundle && $0.processID != ProcessInfo.processInfo.processIdentifier}
                guard let display=content.displays.first,bundle.isEmpty || !apps.isEmpty else {
                    send?(["error":"No display or matching application available."]);return
                }
                let filter=bundle.isEmpty ? SCContentFilter(display:display,excludingWindows:[]) :
                    SCContentFilter(display:display,including:apps,exceptingWindows:[])
                let config=SCStreamConfiguration()
                config.width=8;config.height=8;config.minimumFrameInterval=CMTime(value:1,timescale:1)
                config.capturesAudio=true;config.excludesCurrentProcessAudio=true
                config.sampleRate=48000;config.channelCount=1
                let source=SCStream(filter:filter,configuration:config,delegate:self)
                try source.addStreamOutput(self,type:.audio,sampleHandlerQueue:queue)
                stream=source
                try await source.startCapture()
                guard generation==current else {try? await source.stopCapture();return}
                send?(["ready":true])
            } catch {
                if current==generation { stop();send?(["error":error.localizedDescription]) }
            }
        }
    }
    func stream(_ stream:SCStream,didStopWithError error:Error){
        DispatchQueue.main.async {
            guard self.stream===stream else {return}
            self.stop();self.send?(["error":error.localizedDescription])
        }
    }
    func stream(_ source:SCStream,didOutputSampleBuffer buffer:CMSampleBuffer,of type:SCStreamOutputType){
        guard type == .audio,buffer.isValid,
              let format=buffer.formatDescription,let info=CMAudioFormatDescriptionGetStreamBasicDescription(format)?.pointee,
              info.mChannelsPerFrame==1,info.mSampleRate==48000,info.mBitsPerChannel==32,
              info.mFormatFlags & kAudioFormatFlagIsFloat != 0,
              let block=buffer.dataBuffer else {return}
        let length=CMBlockBufferGetDataLength(block)
        guard length>0,length%4==0 else {return}
        var bytes=Data(count:length)
        let ok=bytes.withUnsafeMutableBytes { p in CMBlockBufferCopyDataBytes(block,atOffset:0,dataLength:length,destination:p.baseAddress!) }
        guard ok==noErr else {return}
        packet.append(bytes)
        if packet.count>=8192 {
            let encoded=packet.base64EncodedString();packet.removeAll(keepingCapacity:true)
            DispatchQueue.main.async { if self.stream===source { self.send?(["pcm":encoded]) } }
        }
    }
}

import NetworkExtension
import SystemExtensions
import Security
import Network

// Keep observation builds functional without requesting system extension privileges.
@available(macOS 11.0,*)
final class NetworkPolicyController:NSObject, OSSystemExtensionRequestDelegate {
    private let identifier="com.highhx.app.filter"
    private var pending:[String:Any]?
    private var busy = false
    private var removing = false
    private var propertyRequest:OSSystemExtensionRequest?
    private var extensionStatus=""
    var report:((String,Bool)->Void)?
    var selectedApplication:((String)->Void)?
    var bundled:Bool {
        let url=Bundle.main.bundleURL.appendingPathComponent("Contents/Library/SystemExtensions/"+identifier+".systemextension")
        guard Bundle.main.object(forInfoDictionaryKey:"HIGHHXFilterStaged") as? Bool != true,
              Bundle(url:url)?.bundleIdentifier==identifier,
              let task=SecTaskCreateFromSelf(nil),
              SecTaskCopyValueForEntitlement(task,"com.apple.developer.system-extension.install" as CFString,nil) as? Bool == true,
              let rights=SecTaskCopyValueForEntitlement(task,"com.apple.developer.networking.networkextension" as CFString,nil) as? [String]
        else {return false}
        return rights.contains("content-filter-provider-systemextension")
    }
    private func finish(_ message:String) {
        busy=false
        pending=nil
        removing=false
        propertyRequest=nil
        let prefix=extensionStatus
        extensionStatus=""
        report?(prefix+message,true)
    }
    private func failure(_ error:Error) {
        let detail=error as NSError
        finish(detail.localizedDescription+" ("+detail.domain+" "+String(detail.code)+"). Check filter permissions in System Settings before retrying.")
    }
    private func chooseApplication() {
        let panel=NSOpenPanel()
        panel.allowedFileTypes=["app"]
        panel.directoryURL=URL(fileURLWithPath:"/Applications")
        guard panel.runModal() == .OK,let url=panel.url else {return}
        var code:SecStaticCode?,info:CFDictionary?
        guard SecStaticCodeCreateWithPath(url as CFURL,[],&code)==errSecSuccess,let code,
              SecCodeCopySigningInformation(code,[],&info)==errSecSuccess,
              let name=(info as NSDictionary?)?[kSecCodeInfoIdentifier] as? String else {
            report?("No signing identifier was found for that application.",true);return
        }
        selectedApplication?(name)
    }
    private func validTarget(_ value:String)->Bool {
        if value.isEmpty || IPv4Address(value) != nil || IPv6Address(value) != nil {return true}
        let name=value.hasSuffix(".") ? String(value.dropLast()) : value
        return name.count<=253 && name.rangeOfCharacter(from:.letters) != nil &&
          name.components(separatedBy:".").allSatisfy {
              $0.range(of:"^[a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?$",options:.regularExpression) != nil
          }
    }
    private func readPolicy(expected:[String:Any]?=nil,disabled:Bool=false) {
        let manager=NEFilterManager.shared()
        manager.loadFromPreferences { [weak self] error in
            guard let self else {return}
            if let error {self.failure(error);return}
            guard let config=manager.providerConfiguration,config.filterDataProviderBundleIdentifier==self.identifier else {
                self.finish("No HIGHHXAPP provider configuration found. No enforcement confirmed.");return
            }
            if !manager.isEnabled {
                self.finish(expected==nil ? "macOS reports the filter disabled." : "Activation failed. The filter is disabled.")
                return
            }
            guard !disabled,config.filterSockets,let saved=config.vendorConfiguration,
                  let name=saved["profile"] as? String,let rules=saved["rules"] as? [[String:Any]],
                  expected.map({NSDictionary(dictionary:$0).isEqual(to:saved)}) ?? true else {
                self.finish("The enabled filter does not match the requested settings. Check System Settings.");return
            }
            self.finish("macOS reports profile "+name+" enabled with "+String(rules.count)+" saved rules. Flow outcomes are unverified.")
        }
    }
    func perform(_ data:[String:Any]) {
        guard bundled else {report?("Observation only. This build has no authorized network extension.",false);return}
        guard !busy else {report?("Waiting for macOS to finish the current request.",true);return}
        guard let action=data["action"] as? String else {return}
        if action=="choose" {chooseApplication();return}
        if action=="status" {
            busy=true
            if #available(macOS 12.0,*) {
                let request=OSSystemExtensionRequest.propertiesRequest(forExtensionWithIdentifier:identifier,queue:.main)
                request.delegate=self
                propertyRequest=request
                OSSystemExtensionManager.shared.submitRequest(request)
            } else {
                extensionStatus="macOS 11 reports preferences only. "
                readPolicy()
            }
            return
        }
        guard ["disable","remove","apply"].contains(action) else {return}
        let applying=action=="apply"
        let alert=NSAlert()
        alert.messageText=applying ? "Apply this socket policy?" : action=="remove" ? "Remove the HIGHHXAPP network extension?" : "Disable filtering?"
        alert.informativeText=action=="remove" ? "Remove macOS filter preferences and request deactivation. Your saved local rules remain." : "Stop filtering new connections. Your rules remain available."
        var policy:[String:Any]?
        if applying {
            guard Bundle.main.bundleURL.resolvingSymlinksInPath().path.hasPrefix("/Applications/") else {
                report?("Install the signed app in /Applications and reopen it before activation.",true);return
            }
            guard let name=data["profile"] as? String,!name.isEmpty,name.count<=255,
                  name.rangeOfCharacter(from:.controlCharacters)==nil,
                  let rules=data["rules"] as? [[String:Any]],(1...250).contains(rules.count) else {
                report?("Choose a profile with active rules.",true);return
            }
            var clean=[[String:Any]](),lines=[String]()
            for row in rules {
                guard row["profile"] as? String == name,
                      let app=row["app"] as? String,app.utf8.count<=255,
                      app.isEmpty || app.range(of:"^[A-Za-z0-9._-]+$",options:.regularExpression) != nil,
                      let domain=row["domain"] as? String,domain.utf8.count<=255,validTarget(domain),
                      !domain.isEmpty || !app.isEmpty,
                      let decision=row["action"] as? String,["Allow","Deny"].contains(decision),
                      let expiry=row["expiry"] as? NSNumber,CFGetTypeID(expiry) != CFBooleanGetTypeID(),
                      expiry.doubleValue.isFinite,expiry.doubleValue<=8640000000000000,
                      expiry.doubleValue==0 || expiry.doubleValue>Date().timeIntervalSince1970*1000 else {
                    report?("Invalid or expired rule. Use a signing identifier and a valid IP or ASCII hostname.",true);return
                }
                clean.append(["profile":name,"app":app,"domain":domain,"action":decision,"expiry":expiry])
                let until=expiry.doubleValue==0 ? "permanent" : DateFormatter.localizedString(from:Date(timeIntervalSince1970:expiry.doubleValue/1000),dateStyle:.medium,timeStyle:.medium)
                lines.append([decision,app.isEmpty ? "all apps" : app,domain.isEmpty ? "all destinations" : domain,until].joined(separator:" · "))
            }
            policy=["profile":name,"rules":clean]
            alert.informativeText="Profile "+name+" applies to new connections, first match wins. Unmatched flows pass. These rules persist after quitting and may disrupt network access. Only hostnames supplied by macOS can match."
            let scroll=NSScrollView(frame:NSRect(x:0,y:0,width:480,height:155))
            let view=NSTextView(frame:scroll.bounds)
            view.isEditable=false
            view.string=lines.joined(separator:"\n")
            view.isVerticallyResizable=true
            scroll.documentView=view
            scroll.hasVerticalScroller=true
            alert.accessoryView=scroll
        }
        alert.addButton(withTitle:applying ? "Apply" : action=="remove" ? "Remove" : "Disable")
        alert.addButton(withTitle:"Cancel")
        guard alert.runModal() == .alertFirstButtonReturn else {return}
        busy=true
        removing=action=="remove"
        pending=policy
        report?("Waiting for macOS…",true)
        if applying {submit()} else {configure(nil)}
    }
    private func submit() {
        let request=removing ? OSSystemExtensionRequest.deactivationRequest(forExtensionWithIdentifier:identifier,queue:.main) :
            OSSystemExtensionRequest.activationRequest(forExtensionWithIdentifier:identifier,queue:.main)
        request.delegate=self
        OSSystemExtensionManager.shared.submitRequest(request)
    }
    private func configure(_ policy:[String:Any]?) {
        let manager=NEFilterManager.shared()
        manager.loadFromPreferences { [weak self] error in
            guard let self else {return}
            if let error {self.failure(error);return}
            if let config=manager.providerConfiguration,config.filterDataProviderBundleIdentifier != self.identifier {
                self.finish("Another filter is configured. No changes made.");return
            }
            if self.removing {
                guard manager.providerConfiguration != nil else {self.submit();return}
                manager.removeFromPreferences { error in
                    if let error {self.failure(error)} else {self.submit()}
                }
                return
            }
            if let policy {
                let config=NEFilterProviderConfiguration()
                config.filterSockets=true
                config.filterPackets=false
                config.filterDataProviderBundleIdentifier=self.identifier
                config.vendorConfiguration=policy
                manager.providerConfiguration=config
                manager.localizedDescription="HIGHHXAPP Network Policy"
            } else if manager.providerConfiguration==nil {
                self.finish("No HIGHHXAPP filter settings found.");return
            }
            manager.isEnabled=policy != nil
            manager.saveToPreferences { error in
                if let error {self.failure(error);return}
                self.readPolicy(expected:policy,disabled:policy==nil)
            }
        }
    }
    @available(macOS 12.0,*)
    func request(_ request:OSSystemExtensionRequest,foundProperties properties:[OSSystemExtensionProperties]) {
        guard request === propertyRequest else {return}
        let entries=properties.map { item -> String in
            let state=item.isUninstalling ? "removal pending" : item.isAwaitingUserApproval ? "awaiting approval" :
                item.isEnabled ? "enabled" : "disabled"
            return "Extension "+item.bundleVersion+" "+state
        }
        extensionStatus=entries.isEmpty ? "No installed extension reported. " : entries.joined(separator:", ")+". "
        readPolicy()
    }
    func requestNeedsUserApproval(_ request:OSSystemExtensionRequest) {
        report?("Approve HIGHHXAPP in System Settings to continue. macOS may also request network filtering permission.",true)
    }
    func request(_ request:OSSystemExtensionRequest,didFinishWithResult result:OSSystemExtensionRequest.Result) {
        guard request !== propertyRequest else {return}
        guard result == .completed else {
            finish(removing ? "Restart to finish removing the extension." : "Restart and apply the policy again.");return
        }
        if removing {finish("macOS accepted deactivation. Local rules retained.")}
        else if let policy=pending {configure(policy)}
        else {finish("No pending policy. Check macOS status.")}
    }
    func request(_ request:OSSystemExtensionRequest,didFailWithError error:Error) {
        if request === propertyRequest {
            extensionStatus="Cannot inspect the installed extension. "+error.localizedDescription+" "
            readPolicy()
        } else {failure(error)}
    }
    func request(_ request:OSSystemExtensionRequest,actionForReplacingExtension existing:OSSystemExtensionProperties,
                 withExtension ext:OSSystemExtensionProperties)->OSSystemExtensionRequest.ReplacementAction {
        return ext.bundleVersion.compare(existing.bundleVersion,options:.numeric) == .orderedDescending ? .replace : .cancel
    }
}
