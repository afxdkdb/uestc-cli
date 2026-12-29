import AppKit
import Carbon
import UserNotifications

/// In-memory projection of the same sanitized tray rows used by the other
/// desktop launchers. It does not read the web view, cookies or campus cache.
@MainActor
final class DesktopMenu: NSObject, UNUserNotificationCenterDelegate {
    private let upcoming = NSMenuItem(title: "近期安排", action: nil, keyEquivalent: "")
    private let notificationStatus = NSMenuItem(title: "后台提醒未开启", action: nil, keyEquivalent: "")
    private var enabled = false
    private var authorized = false
    private var quiet = ["22:30", "07:30"]
    private var alerts: [(kind: String, start: Double, lead: Int, key: String)] = []
    private var sent = Set<String>()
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
        upcoming.action = #selector(toggleSchedule)
        upcoming.target = self
        menu.addItem(upcoming)
        menu.addItem(notificationStatus)
        if !app.smoke { UNUserNotificationCenter.current().delegate = self }
        menu.addItem(.separator())
        if !app.smoke { installKeys() }
        func add(_ title: String, _ selector: Selector) {
            let entry = menu.addItem(withTitle: title, action: selector, keyEquivalent: "")
            entry.target = self
        }
        add("打开成电校园" + (shortcuts.contains(0) ? "    ⌃⌥U" : "（快捷键不可用）"), #selector(openWindow))
        add("显示或隐藏近期安排" + (shortcuts.contains(1) ? "    ⌃⌥T" : "（快捷键不可用）"), #selector(toggleSchedule))
        menu.addItem(.separator())
        add("检查通知权限", #selector(inspectAlerts))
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
        sent.removeAll()
        resetAlerts()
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
            alerts.removeAll { tables.contains($0.kind) }
            refresh()
        }
        guard let events = obj["events"] as? [[Any]] else { return }
        rows.removeAll()
        if !app.smoke, obj["enabled"] as? Bool == true, obj["private"] as? Bool == false,
           let window = obj["quiet"] as? [String], window.count == 2 {
            quiet = window
            alerts = events.prefix(72).compactMap { event in
                guard event.count == 6, let kind = event[0] as? String,
                      ["上课", "考试", "日程", "班车", "出发", "消息"].contains(kind),
                      let start = event[1] as? Double, let lead = event[3] as? Int,
                      (lead > 0 || kind == "消息"), let id = event[4] as? String else { return nil }
                return (kind, start, lead, kind + id + String(start) + "/" + String(lead))
            }
            if !enabled {
                enabled = true
                inspectAlerts()
            }
        } else {
            resetAlerts()
        }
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
        if let row = rows.first(where: { $0.end > now }) {
            let remaining = row.start > now ? row.start - now : row.end - now
            let minutes = Int(ceil(remaining / 60000))
            upcoming.title = row.kind + (row.start > now ? " · 还有 " : "进行中 · 剩余 ") + String(minutes) + " 分钟"
        } else { upcoming.title = hint }
        deliverAlerts(now)
        var lines: [String] = []
        for row in rows where row.end > now {
            let time = stamp.string(from: Date(timeIntervalSince1970: row.start / 1000))
            let line = time + "   " + row.kind + "  " + String(row.title.prefix(14))
            if !lines.contains(line) { lines.append(line) }
            if lines.count == 6 { break }
        }
        text.stringValue = lines.isEmpty ? hint : lines.joined(separator: "\n")
    }

    private func resetAlerts() {
        alerts.removeAll()
        if enabled && !app.smoke { UNUserNotificationCenter.current().removeAllDeliveredNotifications() }
        authorized = false
        enabled = false
        notificationStatus.title = "后台提醒未开启"
    }

    @objc private func inspectAlerts() {
        guard enabled, !app.smoke else {
            notificationStatus.title = "请先在偏好中开启托盘后台提醒并退出隐私模式"
            return
        }
        notificationStatus.title = "正在检查系统通知权限…"
        UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { [weak self] ok, error in
            DispatchQueue.main.async {
                guard let self = self, self.enabled else { return }
                self.authorized = ok && error == nil
                self.notificationStatus.title = self.authorized ? "系统提醒已开启" : "未获授权 · 请在系统设置中允许通知"
                self.refresh()
            }
        }
    }

    // Keep only due times and opaque identifiers in memory. No pending system
    // requests survive account changes, private mode, or application shutdown.
    private func deliverAlerts(_ now: Double) {
        guard enabled, authorized, !owner.isEmpty else { return }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = stamp.timeZone
        let parts = calendar.dateComponents([.hour, .minute], from: Date(timeIntervalSince1970: now / 1000))
        let time = String(format: "%02d:%02d", parts.hour ?? 0, parts.minute ?? 0)
        let muted = quiet[0] < quiet[1] ? (time >= quiet[0] && time < quiet[1]) :
            (quiet[0] > quiet[1] && (time >= quiet[0] || time < quiet[1]))
        sent.formIntersection(Set(alerts.map { $0.key }))
        for row in alerts {
            let due = row.start - Double(row.lead) * 60000
            guard now >= due, now - due < 60000, sent.insert(row.key).inserted, !muted else { continue }
            let message = UNMutableNotificationContent()
            message.title = "成电校园 · " + row.kind
            message.body = row.lead == 0 ? "请查看近期安排" :
                stamp.string(from: Date(timeIntervalSince1970: row.start / 1000)) + " · 北京时间"
            message.sound = .default
            let request = UNNotificationRequest(identifier: UUID().uuidString, content: message, trigger: nil)
            UNUserNotificationCenter.current().add(request) { [weak self] error in
                if error != nil {
                    DispatchQueue.main.async { self?.notificationStatus.title = "提醒未送达 · 请检查通知权限" }
                }
            }
        }
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter,
                                             willPresent notification: UNNotification,
                                             withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        DispatchQueue.main.async { [weak self] in
            completionHandler(self?.enabled == true ? [.banner, .sound] : [])
        }
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter,
                                             didReceive response: UNNotificationResponse,
                                             withCompletionHandler completionHandler: @escaping () -> Void) {
        DispatchQueue.main.async { [weak self] in
            if response.actionIdentifier == UNNotificationDefaultActionIdentifier { self?.openWindow() }
            completionHandler()
        }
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
        resetAlerts()
        if !app.smoke { UNUserNotificationCenter.current().delegate = nil }
        for key in keys { UnregisterEventHotKey(key) }
        keys.removeAll()
        if let installed = handler { RemoveEventHandler(installed); handler = nil }
        panel.orderOut(nil)
        NSStatusBar.system.removeStatusItem(item)
    }
}
