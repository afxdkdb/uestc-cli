import AppKit
import Carbon

/// In-memory projection of the same sanitized tray rows used by the other
/// desktop launchers. It does not read the web view, cookies or campus cache.
@MainActor
final class DesktopMenu: NSObject {
    private unowned let app: Campus
    private let item = NSStatusBar.system.statusItem(withLength: NSStatusItem.variableLength)
    private let panel = NSPanel(contentRect: NSRect(x: 0, y: 0, width: 376, height: 266),
                                styleMask: [.titled, .closable, .nonactivatingPanel],
                                backing: .buffered, defer: false)
    private let text = NSTextField(wrappingLabelWithString: "")
    private let stamp = DateFormatter()
    private var timer: Timer?
    private var keys: [EventHotKeyRef] = []
    private var handler: EventHandlerRef?
    private var owner = ""
    private var hint = "请登录并同步日程"
    private var rows: [(kind: String, start: Double, end: Double, title: String)] = []

    init(_ app: Campus) {
        self.app = app
        super.init()
        stamp.locale = Locale(identifier: "zh_CN")
        stamp.timeZone = TimeZone(secondsFromGMT: 28800)
        stamp.dateFormat = "MM-dd EEE HH:mm"
        if let symbol = NSImage(systemSymbolName: "graduationcap.fill", accessibilityDescription: "成电校园") {
            symbol.isTemplate = true
            item.button?.image = symbol
        } else {
            item.button?.title = "成电"
        }
        item.button?.toolTip = "成电校园"
        let menu = NSMenu()
        let header = NSMenuItem(title: "成电校园", action: nil, keyEquivalent: "")
        menu.addItem(header)
        menu.addItem(.separator())
        if !app.smoke { installKeys() }
        func add(_ title: String, _ selector: Selector) {
            let entry = menu.addItem(withTitle: title, action: selector, keyEquivalent: "")
            entry.target = self
        }
        add("打开成电校园" + (shortcuts.contains(0) ? "    ⌃⌥U" : "（快捷键不可用）"), #selector(openWindow))
        add("显示或隐藏近期安排" + (shortcuts.contains(1) ? "    ⌃⌥T" : "（快捷键不可用）"), #selector(toggleSchedule))
        menu.addItem(.separator())
        add("查看最新正式版", #selector(latest))
        add("退出成电校园", #selector(quit))
        item.menu = menu

        panel.title = "近期安排 · 北京时间"
        panel.center()
        panel.isFloatingPanel = true
        panel.hidesOnDeactivate = false
        panel.isReleasedWhenClosed = false
        panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
        panel.setFrameAutosaveName("CampusUpcomingPanel")
        let root = NSStackView()
        root.orientation = .vertical
        root.alignment = .leading
        root.spacing = 14
        root.edgeInsets = NSEdgeInsets(top: 18, left: 18, bottom: 16, right: 18)
        text.font = .monospacedDigitSystemFont(ofSize: 14, weight: .medium)
        text.lineBreakMode = .byTruncatingTail
        text.maximumNumberOfLines = 6
        root.addArrangedSubview(text)
        text.widthAnchor.constraint(equalToConstant: 340).isActive = true
        let button = NSButton(title: "打开成电校园", target: self, action: #selector(openWindow))
        root.addArrangedSubview(button)
        panel.contentView = root
        timer = Timer.scheduledTimer(withTimeInterval: 20, repeats: true) { [weak self] _ in
            DispatchQueue.main.async { self?.refresh() }
        }
        refresh()
    }

    @objc func openWindow() {
        app.tabs.selectTabViewItem(at: 0)
        app.label()
        NSApp.activate(ignoringOtherApps: true)
        app.window.deminiaturize(nil)
        app.window.makeKeyAndOrderFront(nil)
    }
    @objc private func toggleSchedule() {
        if panel.isVisible { panel.orderOut(nil) }
        else {
            refresh()
            panel.orderFrontRegardless()
        }
    }
    @objc private func latest() {
        NSWorkspace.shared.open(URL(string: "https://github.com/itknow666/uestc-cli/releases/latest")!)
    }
    @objc private func quit() { NSApp.terminate(nil) }

    func clear() {
        rows.removeAll()
        hint = "请登录并同步日程"
        owner = ""
        refresh()
    }

    func receive(_ line: String) {
        guard let data = line.data(using: .utf8), data.count <= 65536,
              let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return }
        if obj["reset"] as? Bool == true { clear(); return }
        if let account = obj["owner"] as? String, account != owner {
            clear()
            owner = account
        }
        if let health = obj["health"] as? String, ["expired", "signed-out"].contains(health) {
            clear()
            return
        }
        guard !owner.isEmpty else { return }
        if let tables = obj["tables"] as? [String] {
            rows.removeAll { tables.contains($0.kind) }
            refresh()
        }
        guard let events = obj["events"] as? [[Any]] else { return }
        rows.removeAll()
        if obj["private"] as? Bool == true {
            hint = "隐私模式已开启"
        } else if obj["details"] as? Bool != true {
            hint = "在偏好中开启菜单栏详情可预览日程"
        } else {
            hint = "暂无近期安排"
            for event in events.prefix(72) {
                guard event.count == 6, let kind = event[0] as? String,
                      ["上课", "考试", "日程"].contains(kind),
                      let start = event[1] as? Double, let end = event[5] as? Double,
                      let title = event[2] as? String else { continue }
                rows.append((kind, start, end, title))
            }
            rows.sort { $0.start < $1.start }
        }
        refresh()
    }
    private func refresh() {
        let now = Date().timeIntervalSince1970 * 1000
        var lines: [String] = []
        for row in rows where row.end > now {
            let time = stamp.string(from: Date(timeIntervalSince1970: row.start / 1000))
            let line = time + "   " + row.kind + "  " + String(row.title.prefix(14))
            if !lines.contains(line) { lines.append(line) }
            if lines.count == 6 { break }
        }
        text.stringValue = lines.isEmpty ? hint : lines.joined(separator: "\n")
    }

    // Carbon offers global combinations without recording keystrokes or
    // requesting accessibility privileges. Do not claim an occupied key.
    private func installKeys() {
        var spec = EventTypeSpec(eventClass: OSType(kEventClassKeyboard), eventKind: UInt32(kEventHotKeyPressed))
        let status = InstallEventHandler(GetApplicationEventTarget(), { _, event, context in
            guard let event = event, let context = context else { return OSStatus(eventNotHandledErr) }
            var key = EventHotKeyID(signature: 0, id: 0)
            let result = GetEventParameter(event, EventParamName(kEventParamDirectObject),
                EventParamType(typeEventHotKeyID), nil, MemoryLayout<EventHotKeyID>.size, nil, &key)
            guard result == noErr, key.signature == 0x55455354 else { return OSStatus(eventNotHandledErr) }
            let target = Unmanaged<DesktopMenu>.fromOpaque(context).takeUnretainedValue()
            let id = key.id
            guard id == 1 || id == 2 else { return OSStatus(eventNotHandledErr) }
            DispatchQueue.main.async {
                if id == 1 { target.openWindow() }
                else { target.toggleSchedule() }
            }
            return noErr
        }, 1, &spec, Unmanaged.passUnretained(self).toOpaque(), &handler)
        guard status == noErr else { return }
        for (offset, code) in [kVK_ANSI_U, kVK_ANSI_T].enumerated() {
            var ref: EventHotKeyRef?
            let key = EventHotKeyID(signature: 0x55455354, id: UInt32(offset + 1))
            if RegisterEventHotKey(UInt32(code), UInt32(controlKey | optionKey), key,
                                   GetApplicationEventTarget(), 0, &ref) == noErr, let ref = ref {
                keys.append(ref)
                shortcuts.insert(offset)
            }
        }
    }
    private var shortcuts = Set<Int>()
    func stop() {
        timer?.invalidate()
        for key in keys { UnregisterEventHotKey(key) }
        keys.removeAll()
        if let installed = handler { RemoveEventHandler(installed); handler = nil }
        panel.orderOut(nil)
        NSStatusBar.system.removeStatusItem(item)
    }
}
