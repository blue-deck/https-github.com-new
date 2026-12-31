import UIKit

final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options: UIScene.ConnectionOptions
  ) {
    guard let scene = scene as? UIWindowScene else { return }
    let site = SiteViewController()
    NewsDesk.shared.site = site
    // What has started the app decides where it begins. A notification comes
    // to NewsDesk by itself.
    if let link = options.userActivities.compactMap(\.webpageURL).first {
      follow(link, on: site)
    } else if let shortcut = options.shortcutItem {
      site.open(shortcut.type)
    }
    #if DEBUG
      if let link = Trial.link { follow(link, on: site) }
    #endif
    let window = UIWindow(windowScene: scene)
    window.rootViewController = site
    window.makeKeyAndVisible()
    self.window = window
  }

  /// A link of the site in an email or in another app.
  func scene(_ scene: UIScene, continue activity: NSUserActivity) {
    guard activity.activityType == NSUserActivityTypeBrowsingWeb,
      let link = activity.webpageURL,
      let site = window?.rootViewController as? SiteViewController
    else { return }
    follow(link, on: site)
  }

  func windowScene(
    _ scene: UIWindowScene,
    performActionFor shortcut: UIApplicationShortcutItem,
    completionHandler: @escaping (Bool) -> Void
  ) {
    let site = window?.rootViewController as? SiteViewController
    site?.open(shortcut.type)
    completionHandler(site != nil)
  }

  private func follow(_ link: URL, on site: SiteViewController) {
    if let path = Site.path(of: link) { site.open(path) }
  }
}
