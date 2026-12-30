import Cocoa
import WebKit

@MainActor final class Dashboard: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    let url = URL(string: "http://127.0.0.1:5179/")!
    let window = NSWindow(contentRect: NSMakeRect(0,0,1160,780),
        styleMask: [.titled,.resizable,.closable,.miniaturizable], backing: .buffered, defer: false)
    let web = WKWebView()
    var retries = 0
    func applicationDidFinishLaunching(_ notification: Notification) {
        let bar = NSMenu()
        func menu(_ title: String) -> NSMenu {
            let item = bar.addItem(withTitle: title, action: nil, keyEquivalent: "")
            let sub = NSMenu(title: title)
            item.submenu = sub
            return sub
        }
        let main = menu("Health Jarvis")
        main.addItem(withTitle:"Hide Health Jarvis", action:#selector(NSApplication.hide(_:)), keyEquivalent:"h")
        main.addItem(withTitle:"Quit Health Jarvis", action:#selector(NSApplication.terminate(_:)), keyEquivalent:"q")
        let edit = menu("Edit")
        for (label,key) in [("Undo","z"),("Cut","x"),("Copy","c"),("Paste","v"),("Select All","a")] {
            edit.addItem(withTitle:label, action:NSSelectorFromString(key == "a" ? "selectAll:" : label.lowercased()+":"), keyEquivalent:key)
        }
        let view = menu("Window")
        view.addItem(withTitle:"Reload Dashboard", action:#selector(reloadDashboard), keyEquivalent:"r").target = self
        view.addItem(withTitle:"Minimize", action:#selector(NSWindow.performMiniaturize(_:)), keyEquivalent:"m")
        view.addItem(withTitle:"Close", action:#selector(NSWindow.performClose(_:)), keyEquivalent:"w")
        NSApp.mainMenu = bar
        window.title = "Health Jarvis"
        window.minSize = NSSize(width:390,height:480)
        window.isReleasedWhenClosed = false
        window.center()
        window.setFrameAutosaveName("Health Jarvis")
        web.navigationDelegate = self
        window.contentView = web
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        reloadDashboard()
    }
    @objc func reloadDashboard() {
        retries = 0
        load()
    }
    func load() { web.load(URLRequest(url:url,cachePolicy:.reloadIgnoringLocalCacheData)) }
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy)->Void) {
        let target = action.request.url
        decisionHandler(target?.scheme == url.scheme && target?.host == url.host && target?.port == url.port ? .allow : .cancel)
    }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard (error as NSError).code != NSURLErrorCancelled else {return}
        if retries < 5 {
            retries += 1
            DispatchQueue.main.asyncAfter(deadline:.now()+1) { self.load() }
        } else {
            let alert = NSAlert()
            alert.messageText = "Dashboard unavailable"
            alert.informativeText = "Open Dashboard.command in your Health-Jarvis folder, then press Command-R here."
            alert.runModal()
        }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
}
MainActor.assumeIsolated {
let app = NSApplication.shared
app.setActivationPolicy(.regular)
let dashboard = Dashboard()
app.delegate = dashboard
withExtendedLifetime(dashboard) { app.run() }
}
