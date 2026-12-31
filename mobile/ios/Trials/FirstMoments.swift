import XCTest

final class FirstMoments: XCTestCase {
  func testTheAppOpens() {
    let app = XCUIApplication()
    app.launch()
    XCTAssertTrue(app.wait(for: .runningForeground, timeout: 20))
  }
}
