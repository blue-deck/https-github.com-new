import XCTest

/// A day of somebody on board, in the order of the numbers, with the stand-in
/// for the site behind the app (mobile/trial/site.mjs). Every step leaves a
/// picture. What fails is tried once more, so the site may know it already.
@MainActor
final class OnBoard: XCTestCase {
  private let app = XCUIApplication()
  private let home = XCUIApplication(bundleIdentifier: "com.apple.springboard")
  private let site = "http://localhost:3000"
  private let yacht = "/yachts/d121f2fa-2e2e-4b96-8f39-6ef7b4210ebf"
  private var pictures = 0

  private var page: XCUIElement { app.webViews.firstMatch }
  private var captain: XCUIElement { page.staticTexts["Kaan Demir"] }
  private var asPDF: XCUIElement { page.buttons["Listeyi PDF olarak kaydet"] }
  /// The picture of the start, or the words for a missing connection.
  private var cover: XCUIElement { app.otherElements["cover"] }

  override func setUp() async throws {
    continueAfterFailure = false
    app.launchEnvironment = ["BLUEDECK_SITE": site]
    app.launchArguments = ["-AppleLanguages", "(tr)", "-AppleLocale", "tr_TR"]
    try await trial("online")
  }

  override func tearDown() async throws {
    XCUIDevice.shared.orientation = .portrait
  }

  /// The very first start: nothing is on this device yet.
  func test01TheFirstStart() async throws {
    try await trial("offline")
    app.launch()
    see(app.staticTexts["Bağlantı yok"], "first-start-offline")
    try await trial("online")
    app.buttons["Yeniden dene"].tap()
    see(page.staticTexts["Giriş yapın"], "login")
    XCTAssertTrue(cover.waitForNonExistence(timeout: 30))
    app.terminate()
  }

  /// The login stays when the app was closed.
  func test02TheLoginStays() async throws {
    start()
    let email = page.textFields["E-posta adresi"]
    let before = try await logins()
    try await until("the login") {
      // What somebody would do whose connection has got stuck.
      let again = self.app.buttons["Yeniden dene"].firstMatch
      if again.exists, again.isHittable { again.tap() }
      return email.exists || self.captain.exists
    }
    if email.exists {
      write("captain@local.test", in: email)
      let password = page.secureTextFields["Şifre"]
      write("Trial-2026!", in: password)
      // The return key sends it. On a small screen the keyboard hides the button.
      password.typeText("\n")
    }
    see(captain, "dashboard")
    app.terminate()
    start()
    see(captain, "dashboard-again")
    let after = try await logins()
    XCTAssertLessThanOrEqual(after, before + 1)
  }

  /// Nothing hides behind the camera, and a finger from the edge beside it goes
  /// back all the same.
  func test03OnItsSide() async throws {
    launch(at: "/dashboard")
    XCTAssertTrue(captain.waitForExistence(timeout: 30))
    XCUIDevice.shared.orientation = .landscapeLeft
    try await Task.sleep(for: .seconds(2))
    keep("on-its-side")
    tap(called("M/Y Deniz Yıldızı", among: page.links))
    let work = page.staticTexts["Arızalar ve işler"].firstMatch
    see(work, "yacht-on-its-side")
    try await Task.sleep(for: .seconds(2))
    goBack(to: captain)
    keep("back-on-its-side")
  }

  func test04Notifications() async throws {
    launch(at: "/settings/notifications")
    let here = called("Bu cihazda", among: page.switches)
    XCTAssertTrue(here.waitForExistence(timeout: 60), app.debugDescription)
    // The page asks iOS first what has been decided.
    XCTAssertTrue(here.wait(for: \.isEnabled, toEqual: true, timeout: 90))
    let isOn = called("bildirim gelir.", among: page.staticTexts)
    if !isOn.exists {
      here.tap()
      // A device that has just been switched on takes more than a minute for
      // its question. One that has asked before does not ask again.
      let allow = home.alerts.buttons.element(boundBy: 1)
      try await until("iOS asks", most: .seconds(300)) { allow.exists || isOn.exists }
      if allow.exists {
        keep("permission")
        allow.tap()
      }
      see(isOn, "notifications-on")
    }
    let devices = try await seen()["devices"] as? [[String: Any]]
    let address = devices?.last?["address"] as? String
    XCTAssertTrue(address?.hasPrefix("https://api.sandbox.push.apple.com/3/device/") == true)

    XCUIDevice.shared.press(.home)
    try await trial("news")
    // Only this device can open what Apple has carried. A simulator without
    // Apple may not let it: then the neutral words lead to the list.
    let words = called(
      "Sintine pompası yine damlatıyor", "Sizi bekleyen bir yenilik var",
      among: home.descendants(matching: .any))
    XCTAssertTrue(words.waitForExistence(timeout: 20), home.debugDescription)
    keep("notification")
    let isOpened = words.label.contains("Sintine")
    print("** the seal of the notification was \(isOpened ? "opened" : "left closed")")
    words.tap()
    see(
      isOpened
        ? called("Sintine pompası damlatıyor", among: page.links)
        : page.staticTexts["Bildirimler"],
      "opened-from-notification")
  }

  func test05AListAsPDF() async throws {
    launch(at: yacht + "/work")
    XCTAssertTrue(asPDF.waitForExistence(timeout: 30))
    tap(asPDF)
    try await readAndClose("pdf")
  }

  func test06APhoto() async throws {
    launch(at: yacht + "/work")
    let before = try await photos()
    let row = called("Sintine pompası damlatıyor", among: page.links)
    XCTAssertTrue(row.waitForExistence(timeout: 30))
    tap(row)
    let add = called("Fotoğraf ekle", among: page.buttons)
    XCTAssertTrue(add.waitForExistence(timeout: 20), app.debugDescription)
    tap(add)
    let library = called(
      "Fotoğraf Arşivi", "Fotoğraf Kitaplığı", "Photo Library", among: app.buttons)
    XCTAssertTrue(library.waitForExistence(timeout: 15), app.debugDescription)
    keep("photo-choice")
    library.tap()
    // The names of a photo differ between the versions of iOS.
    let photo = app.images.matching(
      NSPredicate(
        format: "identifier == 'PXGGridLayout-Info' OR label BEGINSWITH 'Photo'"
          + " OR label BEGINSWITH 'Fotoğraf,'")
    ).firstMatch
    XCTAssertTrue(photo.waitForExistence(timeout: 30), app.debugDescription)
    keep("photos")
    photo.tap()
    // Where more than one can be chosen, iOS wants to hear that this is all.
    let done = called("Ekle", "Add", "Bitti", "Done", among: app.buttons)
    if done.waitForExistence(timeout: 5) { done.tap() }
    try await until("the photo has arrived") { try await self.photos() == before + 1 }
    try await Task.sleep(for: .seconds(2))
    keep("photo-added")
    goBack(to: asPDF)
  }

  func test07APaper() async throws {
    launch(at: yacht + "/documents")
    let paper = called(
      "Bayrak sertifikası", among: page.descendants(matching: .any))
    see(paper, "documents")
    tap(paper)
    let open = called("Dosyayı aç", among: page.descendants(matching: .any))
    XCTAssertTrue(open.waitForExistence(timeout: 15), app.debugDescription)
    open.tap()
    try await readAndClose("document")
  }

  func test08WithoutConnection() async throws {
    launch(at: "/dashboard")
    XCTAssertTrue(captain.waitForExistence(timeout: 30))
    // The site keeps a page some seconds after it was opened.
    try await Task.sleep(for: .seconds(8))
    try await trial("offline")
    app.terminate()
    start()
    see(captain, "offline-dashboard")
    try await Task.sleep(for: .seconds(7))
    keep("offline-note")
  }

  func test09AnInvitation() async throws {
    launch(at: "/invitations/0123456789abcdef0123456789abcdef")
    see(page.staticTexts["S/Y Poyraz"], "invitation")
    let errors = try await seen()["errors"] as? [Any]
    XCTAssertEqual(errors?.count, 0, "no page has complained: \(errors ?? [])")
  }

  /// Only to compare: what iOS does with the same finger in an app of its own.
  func test99TheFingerInSettings() async throws {
    let settings = XCUIApplication(bundleIdentifier: "com.apple.Preferences")
    settings.launch()
    for speed in [XCUIGestureVelocity.fast, .default] {
      let general = settings.descendants(matching: .any)
        .matching(NSPredicate(format: "label == 'General' OR identifier == 'com.apple.settings.general'"))
        .firstMatch
      guard general.waitForExistence(timeout: 20) else {
        print("** no General: \(settings.debugDescription.prefix(2_000))")
        return
      }
      general.tap()
      let about = settings.descendants(matching: .any)
        .matching(NSPredicate(format: "label == 'About'")).firstMatch
      _ = about.waitForExistence(timeout: 10)
      try await Task.sleep(for: .seconds(2))
      keep("settings-general")
      swipeFromEdge(of: settings, speed)
      let isBack = about.waitForNonExistence(timeout: 8)
      print("** in Settings a finger at \(speed.rawValue) \(isBack ? "goes back" : "stays")")
      keep("settings-after")
      if !isBack { settings.navigationBars.buttons.firstMatch.tap() }
    }
  }

  /// In these sizes the store takes the pictures as they are.
  func test10PicturesForTheStore() async throws {
    for (language, place, headlines) in [
      ("tr", "tr_TR", ["Arızalar ve işler", "Bakım", "Envanter", "Seyir defteri"]),
      ("en", "en_GB", ["Defects and work", "Maintenance", "Inventory", "Logbook"]),
    ] {
      app.launchArguments = ["-AppleLanguages", "(\(language))", "-AppleLocale", place]
      let pages = ["": "M/Y Deniz Yıldızı"].merging(
        zip(["/work", "/maintenance", "/inventory", "/logbook"], headlines)) { own, _ in own }
      for (path, headline) in pages.sorted(by: { $0.key < $1.key }) {
        launch(at: yacht + path)
        XCTAssertTrue(page.staticTexts[headline].firstMatch.waitForExistence(timeout: 30), headline)
        // Until the photos have come as well.
        try await Task.sleep(for: .seconds(2))
        keep("store-\(language)\(path.replacingOccurrences(of: "/", with: "-"))")
      }
    }
  }

  // MARK: Hands and eyes

  /// A file opens in the viewer of iOS, above the page.
  private func readAndClose(_ name: String) async throws {
    // Its button has another place and name in every version of iOS. The page
    // behind it may have one of the same name.
    let names = [
      "QLOverlayDoneButtonAccessibilityIdentifier", "Bitti", "Kapat", "kapat", "Done", "Close",
    ]
    let closes = NSPredicate(format: "label IN %@ OR identifier IN %@", names, names)
    let all = app.buttons.matching(closes)
    try await until("the viewer") { all.count > self.page.buttons.matching(closes).count }
    try await Task.sleep(for: .seconds(2))
    keep(name)
    all.element(boundBy: all.count - 1).tap()
  }

  /// Opens the app and waits until the page stands without its cover.
  private func start() {
    app.launch()
    _ = cover.waitForNonExistence(timeout: 60)
  }

  private func launch(at path: String) {
    app.terminate()
    app.launchEnvironment["BLUEDECK_LINK"] = site + path
    start()
    app.launchEnvironment["BLUEDECK_LINK"] = nil
  }

  /// The first one with any of these words in its name.
  private func called(_ names: String..., among parts: XCUIElementQuery) -> XCUIElement {
    let either = names.map { NSPredicate(format: "label CONTAINS %@", $0) }
    return parts.matching(NSCompoundPredicate(orPredicateWithSubpredicates: either)).firstMatch
  }

  /// Moves the page first when the part lies under the bar at the bottom.
  private func tap(_ part: XCUIElement) {
    let height = app.frame.height
    let middle = app.coordinate(withNormalizedOffset: .init(dx: 0.5, dy: 0.5))
    for _ in 0..<8 {
      let place = part.frame.midY
      let away = place - height / 2
      if abs(away) < height / 4 { break }
      let way = min(max(-away, -height / 3), height / 3)
      middle.press(
        forDuration: 0.05, thenDragTo: middle.withOffset(.init(dx: 0, dy: way)),
        withVelocity: .slow, thenHoldForDuration: 0.3)
      // Here the page ends.
      if abs(part.frame.midY - place) < 2 { break }
    }
    part.tap()
  }

  /// With a finger from the edge, as everywhere on an iPhone.
  private func goBack(to part: XCUIElement) {
    for speed in [XCUIGestureVelocity.fast, .default] {
      swipeFromEdge(of: app, speed)
      let isBack = part.waitForExistence(timeout: 10)
      print("** a finger at \(speed.rawValue) \(isBack ? "goes back" : "stays")")
      if isBack { return }
    }
    keep("not-back")
    XCTFail("no way back: \(app.debugDescription.prefix(3_000))")
  }

  private func swipeFromEdge(of app: XCUIApplication, _ speed: XCUIGestureVelocity) {
    app.coordinate(withNormalizedOffset: .init(dx: 0, dy: 0.5)).press(
      forDuration: 0.05, thenDragTo: app.coordinate(withNormalizedOffset: .init(dx: 0.85, dy: 0.5)),
      withVelocity: speed, thenHoldForDuration: 0)
  }

  /// A slow machine loses letters while its keyboard is still coming.
  private func write(_ text: String, in field: XCUIElement) {
    XCTAssertTrue(field.waitForExistence(timeout: 20))
    for _ in 0..<3 {
      field.tap()
      let lesson = called("Continue", "Devam", among: app.buttons)
      if lesson.waitForExistence(timeout: 2) {
        lesson.tap()
        field.tap()
      }
      _ = app.keyboards.firstMatch.waitForExistence(timeout: 10)
      field.typeText(text)
      let written = (field.value as? String)?.count ?? 0
      if written == text.count { return }
      field.typeText(String(repeating: XCUIKeyboardKey.delete.rawValue, count: written))
    }
    XCTFail("\(field.label) stays empty")
  }

  private func see(_ part: XCUIElement, _ name: String) {
    let isThere = part.waitForExistence(timeout: 40)
    // It can already exist behind the cover of the start.
    _ = cover.waitForNonExistence(timeout: 5)
    keep(name)
    XCTAssertTrue(isThere, "\(name): \(app.debugDescription.prefix(6_000))")
  }

  private func keep(_ name: String) {
    pictures += 1
    let picture = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
    picture.name = String(format: "%02d-%@", pictures, name)
    picture.lifetime = .keepAlways
    add(picture)
  }

  private func until(
    _ what: String, most: Duration = .seconds(120), _ isTrue: () async throws -> Bool
  ) async throws {
    let end = ContinuousClock.now + most
    while ContinuousClock.now < end {
      if try await isTrue() { return }
      try await Task.sleep(for: .milliseconds(500))
    }
    keep("missing")
    XCTFail("\(what): \(app.debugDescription.prefix(6_000))")
  }

  // MARK: The stand-in for the site

  private func trial(_ what: String) async throws {
    let (answer, _) = try await URLSession.shared.data(from: URL(string: "\(site)/trial/\(what)")!)
    let said = try JSONSerialization.jsonObject(with: answer) as? [String: Any]
    XCTAssertEqual(said?["ok"] as? Bool, true, String(decoding: answer, as: UTF8.self))
  }

  private func logins() async throws -> Int {
    try await seen()["logins"] as? Int ?? 0
  }

  private func photos() async throws -> Int {
    try await (seen()["photos"] as? [Any])?.count ?? 0
  }

  private func seen() async throws -> [String: Any] {
    let (answer, _) = try await URLSession.shared.data(from: URL(string: "\(site)/trial/seen")!)
    return try JSONSerialization.jsonObject(with: answer) as? [String: Any] ?? [:]
  }
}
