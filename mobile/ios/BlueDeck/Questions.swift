import UIKit
import WebKit

/// What a page of BlueDeck asks the app (app/lib/appShell.ts on the site).
final class Questions: NSObject, WKScriptMessageHandlerWithReply {
  private struct Refused: LocalizedError {
    let errorDescription: String?
    init(_ reason: String) { errorDescription = reason }
  }

  private weak var site: SiteViewController?

  init(from site: SiteViewController) {
    self.site = site
  }

  func userContentController(
    _: WKUserContentController,
    didReceive message: WKScriptMessage,
    replyHandler: @escaping (Any?, String?) -> Void
  ) {
    // What stands inside a page never gets an answer.
    guard message.frameInfo.isMainFrame, Site.owns(message.frameInfo.securityOrigin),
      let question = message.body as? [String: Any], let name = question["ask"] as? String
    else { return replyHandler(nil, "not_allowed") }
    Task { @MainActor in
      #if DEBUG
        // A trial reads in the log of the device what has taken long.
        let began = Date()
        defer { NSLog("BlueDeck was asked: %@ %.1f s", name, Date().timeIntervalSince(began)) }
      #endif
      do {
        replyHandler(try await answer(name, question), nil)
      } catch {
        replyHandler(nil, error.localizedDescription)
      }
    }
  }

  @MainActor
  private func answer(_ name: String, _ question: [String: Any]) async throws -> Any? {
    let news = NewsDesk.shared
    switch name {
    case "ready":
      site?.pageIsReady()
    case "permission":
      return try await news.permission(asking: question["first"] as? Bool ?? false)
    case "address":
      return try await news.address()
    case "forget":
      news.forget()
    case "count":
      try await news.show(count: question["count"] as? Int ?? 0)
    case "clear":
      await news.clear(about: question["link"] as? String ?? "")
    case "settings":
      if let settings = URL(string: UIApplication.openNotificationSettingsURLString) {
        await UIApplication.shared.open(settings)
      }
    default:
      // A newer page can ask what this app does not know yet.
      throw Refused("unknown_question")
    }
    return nil
  }
}
