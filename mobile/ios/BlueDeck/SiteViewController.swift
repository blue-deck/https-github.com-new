import Network
import SafariServices
import UIKit
import WebKit

/// The whole app: one page of BlueDeck after the other in a web view, and in
/// front of it a cover until the first one stands.
final class SiteViewController: UIViewController {
  private let cover = CoverView()
  private lazy var page = makePage()
  private lazy var files = Files(on: self)
  private let connection = NWPathMonitor()
  /// Where to go as soon as there is a web view.
  private var waiting: String?
  /// A page of BlueDeck stands and can be asked something.
  private var stands = false

  override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .header
    page.translatesAutoresizingMaskIntoConstraints = false
    cover.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(page)
    view.addSubview(cover)
    let free = freeArea
    NSLayoutConstraint.activate([
      // What lies beside the page has the colour of the header, also when the
      // page is scrolled. Only the bottom is up to the page.
      page.topAnchor.constraint(equalTo: free.topAnchor),
      page.leadingAnchor.constraint(equalTo: free.leadingAnchor),
      page.trailingAnchor.constraint(equalTo: free.trailingAnchor),
      page.bottomAnchor.constraint(equalTo: view.bottomAnchor),
      cover.topAnchor.constraint(equalTo: view.topAnchor),
      cover.leadingAnchor.constraint(equalTo: view.leadingAnchor),
      cover.trailingAnchor.constraint(equalTo: view.trailingAnchor),
      cover.bottomAnchor.constraint(equalTo: view.bottomAnchor),
    ])
    cover.onRetry = { [weak self] in self?.begin() }
    connection.pathUpdateHandler = { [weak self] path in
      guard path.status == .satisfied else { return }
      DispatchQueue.main.async {
        guard let self, self.cover.saysOffline else { return }
        self.begin()
      }
    }
    connection.start(queue: .global(qos: .utility))
    begin()
  }

  /// Where nothing of iOS is in the way: the clock and the camera, which some
  /// phones have at the side, and the buttons of a window on an iPad.
  private var freeArea: UILayoutGuide {
    if #available(iOS 26, *), traitCollection.userInterfaceIdiom == .pad {
      return view.layoutGuide(for: .safeArea(cornerAdaptation: .vertical))
    }
    return view.safeAreaLayoutGuide
  }

  private func makePage() -> WKWebView {
    let setup = WKWebViewConfiguration()
    // Only BlueDeck itself opens in here. In return iOS lets the site keep its
    // pages for later without a connection, and never clears what it has kept.
    setup.limitsNavigationsToAppBoundDomains = true
    setup.applicationNameForUserAgent = "Mobile/15E148 BlueDeck/\(Bundle.main.version)"
    setup.userContentController.addScriptMessageHandler(
      Questions(from: self), contentWorld: .page, name: "bluedeck")
    let page = WKWebView(frame: .zero, configuration: setup)
    page.navigationDelegate = self
    page.uiDelegate = self
    page.allowsBackForwardNavigationGestures = true
    page.allowsLinkPreview = false
    page.isOpaque = false
    page.backgroundColor = .page
    page.scrollView.backgroundColor = .page
    page.scrollView.contentInsetAdjustmentBehavior = .never
    #if DEBUG
      page.isInspectable = true
    #endif
    return page
  }

  /// Opens the first page, or the one that could not be opened.
  private func begin() {
    cover.wait()
    let path = waiting ?? page.url.flatMap(Site.path(of:)) ?? Site.start
    waiting = path
    page.load(URLRequest(url: Site.page(path)))
  }

  /// Goes to a page of BlueDeck. One that is open goes there by itself, so
  /// that nobody loses what they were writing.
  func open(_ path: String, isNews: Bool = false) {
    guard Site.isPath(path) else { return }
    dismiss(animated: false)
    let whole = isNews ? path + Site.openedFromNews : path
    guard isViewLoaded, stands else {
      waiting = whole
      if isViewLoaded { begin() }
      return
    }
    page.callAsyncJavaScript(
      """
      if (!window.bluedeck) return false;
      window.bluedeck.open(path, isNews);
      return true;
      """,
      arguments: ["path": path, "isNews": isNews], in: nil, in: .page
    ) { [weak self] result in
      if case .success(let followed as Bool) = result, followed { return }
      self?.page.load(URLRequest(url: Site.page(whole)))
    }
  }

  /// Something has arrived. Answers whether it is being read this moment.
  func isReading(_ link: String) async -> Bool {
    guard stands else { return false }
    let answer = try? await page.callAsyncJavaScript(
      "return window.bluedeck ? window.bluedeck.news(link) : false",
      arguments: ["link": link], in: nil, contentWorld: .page)
    return answer as? Bool ?? false
  }

  /// The page says that it is there.
  func pageIsReady() {
    waiting = nil
    stands = true
    // It can be seen two frames later. An older iPad takes its time for them.
    page.callAsyncJavaScript(
      """
      await new Promise((done) =>
        requestAnimationFrame(() => requestAnimationFrame(done)));
      """, in: nil, in: .page
    ) { [weak self] _ in
      if let self, self.stands { self.cover.lift() }
    }
  }

  /// A page did not come. To try again means this one.
  private func missed(_ error: Error) {
    let error = error as NSError
    // Given up for another page, or turned into a download.
    let isOver =
      error.domain == NSURLErrorDomain && error.code == NSURLErrorCancelled
      || error.domain == "WebKitErrorDomain" && error.code == 102
    if isOver { return }
    let missing = error.userInfo[NSURLErrorFailingURLErrorKey] as? URL
    waiting = missing.flatMap(Site.path(of:)) ?? waiting
    cover.sayOffline()
  }

  /// Everything that does not belong in this window.
  private func openBeside(_ url: URL) {
    guard ["http", "https"].contains(url.scheme) else {
      // An email address, a phone number, a place on the map.
      UIApplication.shared.open(url)
      return
    }
    if Site.owns(url) || !Files.isStored(url) {
      let browser = SFSafariViewController(url: url)
      browser.preferredControlTintColor = .header
      present(browser, animated: true)
    } else {
      page.startDownload(using: URLRequest(url: url)) { $0.delegate = self.files }
    }
  }
}

extension SiteViewController: WKNavigationDelegate {
  func webView(
    _ page: WKWebView,
    decidePolicyFor action: WKNavigationAction,
    decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
  ) {
    guard let url = action.request.url else { return decisionHandler(.cancel) }
    if action.shouldPerformDownload { return decisionHandler(.download) }
    // What stands inside a page, such as the security check of a form.
    if let frame = action.targetFrame, !frame.isMainFrame { return decisionHandler(.allow) }
    if action.targetFrame != nil, Site.owns(url) { return decisionHandler(.allow) }
    decisionHandler(.cancel)
    openBeside(url)
  }

  func webView(
    _ page: WKWebView,
    decidePolicyFor response: WKNavigationResponse,
    decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void
  ) {
    let answer = response.response as? HTTPURLResponse
    let isFile = answer?.value(forHTTPHeaderField: "Content-Disposition")?
      .lowercased().hasPrefix("attachment")
    decisionHandler(response.canShowMIMEType && isFile != true ? .allow : .download)
  }

  func webView(_: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
    download.delegate = files
  }

  func webView(
    _: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload
  ) {
    download.delegate = files
  }

  func webView(_: WKWebView, didCommit _: WKNavigation!) {
    // From here on the page before cannot answer any more.
    stands = false
  }

  func webView(_: WKWebView, didFinish _: WKNavigation!) {
    // A page without the program of BlueDeck does not say that it is ready.
    DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in
      guard let self, !self.page.isLoading, !self.cover.saysOffline else { return }
      self.cover.lift()
    }
  }

  func webView(
    _: WKWebView, didFailProvisionalNavigation _: WKNavigation!, withError error: Error
  ) {
    missed(error)
  }

  func webView(_: WKWebView, didFail _: WKNavigation!, withError error: Error) {
    // Only half of it has come. That does not matter once the page works.
    if !stands { missed(error) }
  }

  func webViewWebContentProcessDidTerminate(_ page: WKWebView) {
    // iOS has taken the memory back. An empty page would stay otherwise.
    stands = false
    page.reload()
  }
}

extension SiteViewController: WKUIDelegate {
  /// A link that asks for a window of its own.
  func webView(
    _: WKWebView,
    createWebViewWith _: WKWebViewConfiguration,
    for action: WKNavigationAction,
    windowFeatures _: WKWindowFeatures
  ) -> WKWebView? {
    if let url = action.request.url { openBeside(url) }
    return nil
  }

  func webView(
    _: WKWebView,
    runJavaScriptAlertPanelWithMessage message: String,
    initiatedByFrame _: WKFrameInfo,
    completionHandler: @escaping () -> Void
  ) {
    ask(message, answers: [(String(localized: "OK"), .default, completionHandler)])
  }

  func webView(
    _: WKWebView,
    runJavaScriptConfirmPanelWithMessage message: String,
    initiatedByFrame _: WKFrameInfo,
    completionHandler: @escaping (Bool) -> Void
  ) {
    ask(
      message,
      answers: [
        (String(localized: "Cancel"), .cancel, { completionHandler(false) }),
        (String(localized: "OK"), .default, { completionHandler(true) }),
      ])
  }

  private func ask(
    _ message: String, answers: [(String, UIAlertAction.Style, () -> Void)]
  ) {
    let question = UIAlertController(title: nil, message: message, preferredStyle: .alert)
    for (title, style, answer) in answers {
      question.addAction(UIAlertAction(title: title, style: style) { _ in answer() })
    }
    present(question, animated: true)
  }
}

extension Bundle {
  var version: String {
    object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String ?? "0"
  }
}

extension UIColor {
  /// As in app/globals.css: behind the logo, and behind every page.
  static let header = UIColor(red: 0x04 / 255, green: 0x16 / 255, blue: 0x29 / 255, alpha: 1)
  static let page = UIColor(red: 0xF5 / 255, green: 0xF8 / 255, blue: 0xFB / 255, alpha: 1)
}
