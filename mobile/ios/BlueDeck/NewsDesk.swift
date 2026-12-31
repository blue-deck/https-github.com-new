import UIKit
import UserNotifications

/// Notifications while BlueDeck is closed: whether they are wanted, where they
/// go, and what happens to one that has come.
@MainActor
final class NewsDesk: NSObject {
  static let shared = NewsDesk()

  weak var site: SiteViewController? {
    didSet { if let link = waiting { tapped(link) } }
  }
  /// The tap that has started the app comes before there is a page.
  private var waiting: String?
  private var asking: [UUID: CheckedContinuation<Data, Error>] = [:]
  private let center = UNUserNotificationCenter.current()

  private struct NoAnswer: LocalizedError {
    var errorDescription: String? { "no_answer" }
  }

  /// What the member has decided, in the words of a browser.
  func permission(asking: Bool) async throws -> String {
    if asking {
      // Whoever has decided before gets the same answer without a question.
      let isGranted = try await center.requestAuthorization(options: [.alert, .badge, .sound])
      return isGranted ? "granted" : "denied"
    }
    switch await center.notificationSettings().authorizationStatus {
    case .notDetermined: return "default"
    case .denied: return "denied"
    default: return "granted"
    }
  }

  /// Where Apple takes a notification for this device, and the keys BlueDeck
  /// seals it with.
  func address() async throws -> [String: String] {
    let token = try await deviceToken().map { String(format: "%02x", $0) }.joined()
    let keys = try KeyChest.open() ?? KeyChest.fill()
    var answer = keys.forBlueDeck
    answer["address"] = "https://\(Self.apple)/3/device/\(token)"
    return answer
  }

  /// An app from Xcode is known to another part of Apple than one from the
  /// store.
  private static let apple: String = {
    #if DEBUG
      return "api.sandbox.push.apple.com"
    #else
      return "api.push.apple.com"
    #endif
  }()

  private func deviceToken() async throws -> Data {
    #if DEBUG
      // The computers of the trials are nobody's phone. Apple does not answer.
      if Trial.site != nil { return Data(repeating: 0xAB, count: 32) }
    #endif
    let mine = UUID()
    return try await withCheckedThrowingContinuation { answer in
      asking[mine] = answer
      UIApplication.shared.registerForRemoteNotifications()
      // Without a connection iOS says nothing at all.
      Task {
        try? await Task.sleep(for: .seconds(15))
        asking.removeValue(forKey: mine)?.resume(throwing: NoAnswer())
      }
    }
  }

  func deviceIsKnown(_ token: Data) { answer(.success(token)) }

  func deviceStaysUnknown(_ error: Error) { answer(.failure(error)) }

  private func answer(_ result: Result<Data, Error>) {
    let all = asking.values
    asking = [:]
    for one in all { one.resume(with: result) }
  }

  /// After signing out nothing may come any more, and nobody can open what
  /// was already on its way.
  func forget() {
    // A page asks for this with every start. Without Apple in reach iOS takes
    // its time for it, so only a device that is known goes that way.
    if UIApplication.shared.isRegisteredForRemoteNotifications {
      UIApplication.shared.unregisterForRemoteNotifications()
    }
    KeyChest.empty()
  }

  func show(count: Int) async throws {
    try await center.setBadgeCount(max(0, count))
  }

  /// Takes notifications off the screen: those about a page, or all.
  func clear(about link: String) async {
    if link.isEmpty { return center.removeAllDeliveredNotifications() }
    let shown = await center.deliveredNotifications()
      .map(\.request)
      .filter { $0.content.userInfo[News.link] as? String == link }
    center.removeDeliveredNotifications(withIdentifiers: shown.map(\.identifier))
  }

  private func tapped(_ link: String) {
    guard let site else { return waiting = link }
    waiting = nil
    site.open(link, isNews: true)
  }

  /// The page it is about; one that could not be opened leads to the list.
  private nonisolated static func link(of notification: UNNotification) -> String {
    let link = notification.request.content.userInfo[News.link] as? String
    return link.flatMap { Site.isPath($0) ? $0 : nil } ?? "/notifications"
  }
}

extension NewsDesk: UNUserNotificationCenterDelegate {
  /// It comes while BlueDeck is open.
  nonisolated func userNotificationCenter(
    _: UNUserNotificationCenter,
    willPresent notification: UNNotification,
    withCompletionHandler show: @escaping (UNNotificationPresentationOptions) -> Void
  ) {
    let link = Self.link(of: notification)
    Task { @MainActor in
      let isRead = await site?.isReading(link) ?? false
      show(isRead ? [] : [.banner, .list, .sound, .badge])
    }
  }

  nonisolated func userNotificationCenter(
    _: UNUserNotificationCenter,
    didReceive response: UNNotificationResponse,
    withCompletionHandler done: @escaping () -> Void
  ) {
    let isTap = response.actionIdentifier == UNNotificationDefaultActionIdentifier
    let link = Self.link(of: response.notification)
    Task { @MainActor in
      if isTap { tapped(link) }
      done()
    }
  }
}
