import WebKit

/// The site this app is a window for.
enum Site {
  static let address: URL = {
    #if DEBUG
      // The trials run with a stand-in for the site on the same computer.
      if let given = Trial.site { return given }
    #endif
    return URL(string: "https://www.bluedeck.app")!
  }()

  /// Where somebody begins who opens the app.
  static let start = "/dashboard"

  /// The mark that tells a page that it was opened from a notification.
  static let openedFromNews = "#news"

  static func owns(_ url: URL) -> Bool {
    url.scheme == address.scheme && url.port == address.port
      && (url.host == address.host || "www.\(url.host ?? "")" == address.host)
  }

  static func owns(_ origin: WKSecurityOrigin) -> Bool {
    origin.protocol == address.scheme && origin.host == address.host
      && origin.port == address.port ?? 0
  }

  static func page(_ path: String) -> URL {
    URL(string: path, relativeTo: address)?.absoluteURL ?? address
  }

  /// The page a link of the site leads to, without the address of the site.
  static func path(of url: URL) -> String? {
    guard owns(url), let parts = URLComponents(url: url, resolvingAgainstBaseURL: true)
    else { return nil }
    let path = parts.percentEncodedPath.isEmpty ? "/" : parts.percentEncodedPath
    let query = parts.percentEncodedQuery.map { "?\($0)" } ?? ""
    let mark = parts.percentEncodedFragment.map { "#\($0)" } ?? ""
    return path + query + mark
  }

  /// A page of the site and nothing else, whoever names it.
  static func isPath(_ text: String) -> Bool {
    text.hasPrefix("/") && !text.hasPrefix("//") && !text.contains("\\")
  }
}

#if DEBUG
  /// What a trial gives the app when it starts it; never part of the store.
  enum Trial {
    private static let given = ProcessInfo.processInfo.environment

    static let site = given["BLUEDECK_SITE"].flatMap(URL.init(string:))
    /// A link from another app that has opened this one.
    static let link = given["BLUEDECK_LINK"].flatMap(URL.init(string:))
  }
#endif
