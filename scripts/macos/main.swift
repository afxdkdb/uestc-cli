import AppKit
import WebKit

final class Campus: NSObject, NSApplicationDelegate, WKUIDelegate, WKNavigationDelegate, WKDownloadDelegate {
    let server = Process(), input = Pipe(), errors = Pipe()
    let schoolStore = WKWebsiteDataStore.nonPersistent()
    let tabs = NSTabView(), status = NSTextField(labelWithString: "正在启动…")
    let sites = ["", "https://idas.uestc.edu.cn/authserver/login",
                 "https://eams.uestc.edu.cn/eams/login.action", "https://webvpn.uestc.edu.cn/"]
    var views: [WKWebView] = []
    var window: NSWindow!
    var desktop: DesktopMenu?
    var port: Int?
    var stopping = false
    let smoke = CommandLine.arguments.contains("--smoke")

    func applicationDidFinishLaunching(_ notification: Notification) {
        window = NSWindow(contentRect: NSRect(x:0,y:0,width:1200,height:800),
                          styleMask:[.titled,.closable,.miniaturizable,.resizable],backing:.buffered,defer:false)
        window.isReleasedWhenClosed = false
        window.title = "成电校园"
        window.minSize = NSSize(width:820,height:580)
        window.center()
        let bar = NSStackView()
        bar.orientation = .horizontal
        for (i,title) in ["校园控制台","统一身份认证","本科教务","WebVPN","返回","刷新","微信登录"].enumerated() {
            let button = NSButton(title:title,target:self,action:#selector(click(_:)))
            button.tag = i
            bar.addArrangedSubview(button)
            if i < sites.count {
                let config = WKWebViewConfiguration()
                config.websiteDataStore = i == 0 ? .default() : schoolStore
                let web = WKWebView(frame:.zero,configuration:config)
                web.uiDelegate = self
                web.navigationDelegate = self
                web.allowsBackForwardNavigationGestures = true
                views.append(web)
                let tab = NSTabViewItem(identifier:i)
                tab.view = web
                tabs.addTabViewItem(tab)
            }
        }
        status.lineBreakMode = .byTruncatingTail
        bar.addArrangedSubview(status)
        tabs.tabViewType = .noTabsNoBorder
        let root = window.contentView!
        for v in [bar as NSView,tabs] {
            v.translatesAutoresizingMaskIntoConstraints = false
            root.addSubview(v)
        }
        NSLayoutConstraint.activate([
            bar.leadingAnchor.constraint(equalTo:root.leadingAnchor,constant:12),
            bar.trailingAnchor.constraint(lessThanOrEqualTo:root.trailingAnchor,constant:-8),
            bar.topAnchor.constraint(equalTo:root.topAnchor,constant:8),
            tabs.topAnchor.constraint(equalTo:bar.bottomAnchor,constant:8),
            tabs.bottomAnchor.constraint(equalTo:root.bottomAnchor),
            tabs.leadingAnchor.constraint(equalTo:root.leadingAnchor),
            tabs.trailingAnchor.constraint(equalTo:root.trailingAnchor)])
        tabs.selectTabViewItem(at:0)
        let menu = NSMenu()
        for (name,items) in [("成电校园",[("退出成电校园","terminate:","q")]),
                             ("编辑",[("撤销","undo:","z"),("剪切","cut:","x"),("复制","copy:","c"),("粘贴","paste:","v"),("全选","selectAll:","a")])] {
            let item = NSMenuItem()
            menu.addItem(item)
            let sub = NSMenu(title:name)
            item.submenu = sub
            for (title,action,key) in items { sub.addItem(withTitle:title,action:NSSelectorFromString(action),keyEquivalent:key) }
        }
        NSApp.mainMenu = menu
        desktop = DesktopMenu(self)
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        launch()
    }

    func launch() {
        let base = Bundle.main.resourceURL!
        #if arch(arm64)
        let arch = "arm64"
        #else
        let arch = "x64"
        #endif
        server.executableURL = base.deletingLastPathComponent().appendingPathComponent("MacOS/node-" + arch)
        server.currentDirectoryURL = base
        server.arguments = ["dist/bin/uestc.js","ui","--no-open","--port","0","--reopen-on-stdin"]
        var environment = ProcessInfo.processInfo.environment
        environment["UESTC_CAMPUS_TRAY"] = "1"
        environment["UESTC_CAMPUS_TRAY_VERSION"] = "2"
        environment["UESTC_CAMPUS_NOTIFY"] = smoke ? "0" : "1"
        server.environment = environment
        server.standardInput = input
        server.standardOutput = FileHandle.nullDevice
        server.standardError = errors
        server.terminationHandler = { _ in DispatchQueue.main.async { self.fail("本地服务已停止，请重新启动。") } }
        do { try server.run() } catch { fail("无法启动内置运行环境。"); return }
        DispatchQueue.global().async {
            var data = Data()
            while true {
                let part = self.errors.fileHandleForReading.availableData
                if part.isEmpty { return }
                data.append(part)
                while let end = data.firstIndex(of:10) {
                    let line = String(decoding:data[..<end],as:UTF8.self)
                    data.removeSubrange(...end)
                    if line.hasPrefix("[campus-tray]") {
                        let payload = String(line.dropFirst("[campus-tray]".count))
                        DispatchQueue.main.async { self.desktop?.receive(payload) }
                        continue
                    }
                    if let range = line.range(of:"http://127[.]0[.]0[.]1:[0-9]+/[?]token=[a-f0-9]{48}$",options:.regularExpression),
                       let url = URL(string:String(line[range])) {
                        DispatchQueue.main.async {
                            guard self.port == nil else { return }
                            self.port = url.port
                            self.views[0].load(URLRequest(url:url))
                        }
                    }
                }
                if data.count > 65536 { data.removeAll() }
            }
        }
        DispatchQueue.main.asyncAfter(deadline:.now()+30) {
            if self.port == nil || self.smoke { self.fail("启动超时") }
        }
    }
    func fail(_ message:String) {
        if stopping { return }
        if smoke { stop(); exit(1) }
        desktop?.clear()
        status.stringValue = message
    }
    func stop() {
        guard !stopping else { return }
        stopping = true
        desktop?.stop()
        desktop = nil
        input.fileHandleForWriting.closeFile()
        guard server.isRunning else { return }
        // Allow the CLI to drain requests, then reap only our own child.
        for _ in 0..<40 {
            if !server.isRunning { return }
            Thread.sleep(forTimeInterval:0.05)
        }
        if server.isRunning { server.terminate() }
        for _ in 0..<20 {
            if !server.isRunning { return }
            Thread.sleep(forTimeInterval:0.05)
        }
        if server.isRunning {
            kill(server.processIdentifier, SIGKILL)
            server.waitUntilExit()
        }
    }
    func applicationWillTerminate(_ notification:Notification) { stop() }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication) -> Bool { smoke }
    func applicationShouldHandleReopen(_ sender:NSApplication, hasVisibleWindows flag:Bool) -> Bool {
        desktop?.openWindow()
        return true
    }
    var active: WKWebView { tabs.selectedTabViewItem!.view as! WKWebView }
    func label() {
        status.stringValue = active === views[0] ? "校园控制台" : (active.url?.host ?? "正在连接…")
    }
    @objc func click(_ button:NSButton) {
        switch button.tag {
        case 4: if active.canGoBack { active.goBack() }
        case 5: active.reload()
        case 6:
            tabs.selectTabViewItem(at:0)
            if let url = active.url, local(url) {
                active.evaluateJavaScript("document.getElementById('profileLogin')?.click()")
            }
        default:
            tabs.selectTabViewItem(at:button.tag)
            if button.tag > 0 && active.url == nil { active.load(URLRequest(url:URL(string:sites[button.tag])!)) }
        }
        label()
    }
    func local(_ u:URL) -> Bool {
        port != nil && u.scheme == "http" && u.host == "127.0.0.1" && u.port == port
    }
    func allowed(_ u:URL) -> Bool {
        guard let h = u.host?.lowercased(), u.scheme == "https", u.port == nil || u.port == 443,
              u.user == nil, u.password == nil else { return false }
        return h == "uestc.edu.cn" || h.hasSuffix(".uestc.edu.cn") ||
            ["open.weixin.qq.com","mp.weixin.qq.com","login.weixin.qq.com","res.wx.qq.com","open.work.weixin.qq.com"].contains(h)
    }
    func webView(_ web:WKWebView, decidePolicyFor action:WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy)->Void) {
        guard let url = action.request.url else { decisionHandler(.cancel);return }
        if action.targetFrame?.isMainFrame == false { decisionHandler(.allow);return }
        if web === views[0] && (local(url) || (url.scheme == "blob" && action.shouldPerformDownload)) {
            decisionHandler(action.shouldPerformDownload ? .download : .allow);return
        }
        guard allowed(url) else { status.stringValue = "已拦截非校园页面";decisionHandler(.cancel);return }
        if web === views[0] || action.targetFrame == nil {
            decisionHandler(.cancel)
            let i = url.host == "webvpn.uestc.edu.cn" ? 3 : (url.host == "idas.uestc.edu.cn" ? 1 : 2)
            tabs.selectTabViewItem(at:i)
            views[i].load(action.request)
            label()
        } else { decisionHandler(.allow) }
    }
    func webView(_ web:WKWebView, didFinish navigation:WKNavigation!) {
        label()
        if smoke && web === views[0] {
            web.evaluateJavaScript("!!document.getElementById('mainNav') && location.search === ''") { value,_ in
                self.stop()
                exit(value as? Bool == true ? 0 : 1)
            }
        }
    }
    func webView(_ web:WKWebView, decidePolicyFor response:WKNavigationResponse,
                 decisionHandler:@escaping (WKNavigationResponsePolicy)->Void) {
        let attachment = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField:"Content-Disposition")?.lowercased().contains("attachment") == true
        decisionHandler(attachment || !response.canShowMIMEType ? .download : .allow)
    }
    func webView(_ web:WKWebView,navigationAction:WKNavigationAction,didBecome download:WKDownload){download.delegate=self}
    func webView(_ web:WKWebView,navigationResponse:WKNavigationResponse,didBecome download:WKDownload){download.delegate=self}
    func download(_ download:WKDownload, decideDestinationUsing response:URLResponse,suggestedFilename:String,
                  completionHandler:@escaping(URL?)->Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = (suggestedFilename as NSString).lastPathComponent
        panel.beginSheetModal(for:window){ result in completionHandler(result == .OK ? panel.url : nil) }
    }
    func webView(_ web:WKWebView,runOpenPanelWith parameters:WKOpenPanelParameters,initiatedByFrame frame:WKFrameInfo,
                 completionHandler:@escaping([URL]?)->Void) {
        let panel = NSOpenPanel()
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.beginSheetModal(for:window){ result in completionHandler(result == .OK ? panel.urls : nil) }
    }
    func webView(_ web:WKWebView,runJavaScriptConfirmPanelWithMessage message:String,initiatedByFrame frame:WKFrameInfo,
                 completionHandler:@escaping(Bool)->Void) {
        let alert = NSAlert()
        alert.messageText = frame.securityOrigin.host
        alert.informativeText = message
        alert.addButton(withTitle:"确认")
        alert.addButton(withTitle:"取消")
        alert.beginSheetModal(for:window){ completionHandler($0 == .alertFirstButtonReturn) }
    }
}
let app = NSApplication.shared
let delegate = Campus()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
