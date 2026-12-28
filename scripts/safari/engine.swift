// Safari's engine without its window, for scripts/safari/look.mjs. It reads one
// command as JSON from each line and answers each with a line of its own.

import AppKit
import WebKit

/// What a page complains about, told to the engine from inside the page.
let listen = """
  const tell = (text) => window.webkit.messageHandlers.said.postMessage(text);
  const words = (value) => value?.stack || value?.message || String(value);
  for (const kind of ["error", "warn"]) {
    const own = console[kind];
    console[kind] = (...all) => {
      tell(`${kind}: ${all.map(words).join(" ").slice(0, 300)}`);
      own.apply(console, all);
    };
  }
  addEventListener("error", (event) => tell(`thrown: ${words(event.error ?? event.message)}`));
  addEventListener("unhandledrejection", (event) => tell(`rejected: ${words(event.reason)}`));
  """

let version = "Version/26.2"
let mac = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) \(version) Safari/605.1.15"
let phone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) \(version) Mobile/15E148 Safari/604.1"

final class Engine: NSObject, WKNavigationDelegate, WKScriptMessageHandler {
  let page: WKWebView
  let window: NSWindow
  var arrived: ((String?) -> Void)?
  var said: [String] = []

  override init() {
    let setup = WKWebViewConfiguration()
    // Every run begins without cookies and without anything kept.
    setup.websiteDataStore = .nonPersistent()
    setup.userContentController.addUserScript(
      WKUserScript(source: listen, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    page = WKWebView(frame: .zero, configuration: setup)
    window = NSWindow(contentRect: .zero, styleMask: .borderless, backing: .buffered, defer: false)
    super.init()
    setup.userContentController.add(self, name: "said")
    page.navigationDelegate = self
    window.contentView = page
    window.ignoresMouseEvents = true
    window.alphaValue = 0.01
    // Animations go on although other windows cover this one.
    let covered = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
    if page.responds(to: covered) {
      typealias Switch = @convention(c) (AnyObject, Selector, Bool) -> Void
      unsafeBitCast(page.method(for: covered), to: Switch.self)(page, covered, false)
    }
    window.orderBack(nil)
  }

  func userContentController(_: WKUserContentController, didReceive message: WKScriptMessage) {
    said.append(String(describing: message.body))
  }
  func webView(_: WKWebView, didFinish _: WKNavigation!) { arrive(nil) }
  func webView(_: WKWebView, didFail _: WKNavigation!, withError error: Error) {
    arrive(error.localizedDescription)
  }
  func webView(_: WKWebView, didFailProvisionalNavigation _: WKNavigation!, withError error: Error) {
    arrive(error.localizedDescription)
  }
  func arrive(_ problem: String?) {
    let waiting = arrived
    arrived = nil
    waiting?(problem)
  }

  func answer(_ id: Any?, _ value: Any? = nil, problem: String? = nil) {
    var line: [String: Any] = ["id": id ?? 0]
    if let value { line["value"] = value }
    if let problem { line["problem"] = problem }
    guard let data = try? JSONSerialization.data(withJSONObject: line) else { return }
    FileHandle.standardOutput.write(data + Data("\n".utf8))
  }

  func take(_ command: [String: Any]) {
    let id = command["id"]
    if let size = command["size"] as? [Double] {
      window.setContentSize(NSSize(width: size[0], height: size[1]))
      page.customUserAgent = size[0] < 768 ? phone : mac
      answer(id)
    } else if let address = command["open"] as? String, let url = URL(string: address) {
      arrived = { [weak self] problem in self?.answer(id, problem: problem) }
      page.load(URLRequest(url: url))
    } else if let code = command["run"] as? String {
      page.callAsyncJavaScript(
        "return JSON.stringify((await (async () => { \(code) })()) ?? null)",
        arguments: [:], in: nil, in: .page
      ) { [weak self] result in
        switch result {
        case .success(let value): self?.answer(id, value)
        case .failure(let error): self?.answer(id, problem: String(describing: error))
        }
      }
    } else if let path = command["picture"] as? String {
      page.takeSnapshot(with: nil) { [weak self] image, error in
        guard let tiff = image?.tiffRepresentation,
          let png = NSBitmapImageRep(data: tiff)?.representation(using: .png, properties: [:])
        else { return self?.answer(id, problem: String(describing: error)) ?? () }
        try? png.write(to: URL(fileURLWithPath: path))
        self?.answer(id)
      }
    } else {
      answer(id, said)
      said = []
    }
  }
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let engine = Engine()
DispatchQueue.global().async {
  while let line = readLine() {
    let command = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any]
    if let command { DispatchQueue.main.async { engine.take(command) } }
  }
  exit(0)
}
app.run()
