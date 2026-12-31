import Foundation

/// One notification, as BlueDeck writes it (app/lib/deliveriesServer.ts).
struct News: Decodable {
  let title: String
  let body: String
  /// The page of BlueDeck it is about.
  let link: String
  /// A newer one about the same has the same tag.
  let tag: String
  let unread: Int

  /// Under these names a notification carries its content.
  static let sealed = "sealed"
  static let link = "link"

  /// Opens what came through Apple; nothing when it was not meant for here.
  init?(_ content: [AnyHashable: Any], keys: NewsKeys?) {
    guard let keys,
      let text = content[Self.sealed] as? String,
      let sealed = Data(base64URL: text),
      let opened = try? Seal.open(sealed, with: keys),
      let news = try? JSONDecoder().decode(News.self, from: opened)
    else { return nil }
    self = news
  }
}
