// Plays every address in WebKit (the engine of Safari) inside an https page, muted, and records which ones sound.
// Usage: swiftc -O -o probe webkit-probe.swift && ./probe <in.json> <out.json> [parallel] [timeout]
// in.json: [{"id": "...", "url": "https://..."}]   out.json: {"id": "ok" | "reason"}
import AppKit
import WebKit

struct Entry: Codable { let id: String; let url: String }

@MainActor
final class Probe: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    let entries: [Entry], output: String, timeout: Double
    var next = 0
    var results: [String: String] = [:]
    var views: [WKWebView] = []
    // WebKit suspends the media of pages that are in no window.
    let window = NSWindow(contentRect: .init(x: 0, y: 0, width: 200, height: 200), styleMask: .borderless, backing: .buffered, defer: false)

    init(entries: [Entry], output: String, parallel: Int, timeout: Double) {
        self.entries = entries; self.output = output; self.timeout = timeout
        super.init()
        for _ in 0..<max(1, parallel / 4) {
            let configuration = WKWebViewConfiguration()
            configuration.mediaTypesRequiringUserActionForPlayback = []
            configuration.websiteDataStore = .nonPersistent()
            configuration.preferences.inactiveSchedulingPolicy = .none
            configuration.userContentController.add(self, name: "done")
            let view = WKWebView(frame: .init(x: 0, y: 0, width: 200, height: 200), configuration: configuration)
            view.navigationDelegate = self
            window.alphaValue = 0.01
            window.ignoresMouseEvents = true
            window.orderBack(nil)
            view.loadHTMLString("<!doctype html><title>probe</title>", baseURL: URL(string: "https://probe.example/")!)
            window.contentView!.addSubview(view)
            views.append(view)
        }
    }

    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) { for _ in 0..<4 { feed(view) } }

    func feed(_ view: WKWebView) {
        guard next < entries.count else { return }
        let entry = entries[next]; next += 1
        let script = """
        (() => { const a = document.createElement('audio'); a.volume = 0; let over = false; const t0 = Date.now();
          const end = r => { if (over) return; over = true; clearInterval(timer); a.removeAttribute('src'); a.load(); webkit.messageHandlers.done.postMessage({ id, r }); };
          const timer = setInterval(() => { if (a.currentTime > 1.2) end('ok'); else if (Date.now() - t0 > \(Int(timeout * 1000))) end('timeout'); }, 250);
          a.onerror = () => end('error ' + (a.error ? a.error.code : '')); a.src = url; a.play().catch(e => end(e.name)); })()
        """
        view.callAsyncJavaScript(script, arguments: ["id": entry.id, "url": entry.url], in: nil, in: .page) { _ in }
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let id = body["id"] as? String, let result = body["r"] as? String else { return }
        results[id] = result
        if results.count % 200 == 0 || results.count == entries.count {
            print("\(results.count)/\(entries.count) ok=\(results.values.filter { $0 == "ok" }.count)"); fflush(stdout)
            try? JSONEncoder().encode(results).write(to: URL(fileURLWithPath: output))
        }
        if results.count == entries.count { exit(0) }
        if let view = message.webView { feed(view) }
    }
}

let arguments = CommandLine.arguments
let entries = try JSONDecoder().decode([Entry].self, from: Data(contentsOf: URL(fileURLWithPath: arguments[1])))
let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let probe = MainActor.assumeIsolated {
    Probe(entries: entries, output: arguments[2], parallel: arguments.count > 3 ? Int(arguments[3])! : 24, timeout: arguments.count > 4 ? Double(arguments[4])! : 15)
}
app.run()
