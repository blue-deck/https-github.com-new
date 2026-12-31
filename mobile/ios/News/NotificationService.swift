import UserNotifications

/// Opens a sealed notification before iOS shows it. Apple has carried it, but
/// only this device can read what it says (app/lib/applePushServer.ts).
final class NotificationService: UNNotificationServiceExtension {
  override func didReceive(
    _ request: UNNotificationRequest,
    withContentHandler show: @escaping (UNNotificationContent) -> Void
  ) {
    guard let content = request.content.mutableCopy() as? UNMutableNotificationContent,
      let news = News(content.userInfo, keys: KeyChest.open())
    else { return show(request.content) }
    content.title = news.title
    content.body = news.body
    content.badge = news.unread as NSNumber
    content.threadIdentifier = news.tag
    content.userInfo = [News.link: news.link]
    show(content)
  }
}
