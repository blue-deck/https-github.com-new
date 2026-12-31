import XCTest

/// A finger that swipes like a real one: it gets faster, and is lifted while it
/// still moves. The one XCTest offers stops first. From iOS 26 on that counts
/// as having thought better of it, and the page before does not come: in Safari
/// just the same. XCTest keeps the parts for such a path to itself. They are
/// for the trials only and never in the app.
@MainActor
enum RealFinger {
  private typealias Touch = @convention(c) (AnyObject, Selector, CGPoint, Double) -> Made
  private typealias Move = @convention(c) (AnyObject, Selector, CGPoint, Double) -> Void
  private typealias Lift = @convention(c) (AnyObject, Selector, Double) -> Void
  private typealias Name = @convention(c) (AnyObject, Selector, NSString, Int, Int) -> Made
  private typealias Add = @convention(c) (AnyObject, Selector, AnyObject) -> Void
  private typealias Send = @convention(c) (AnyObject, Selector, Failure) -> Bool
  private typealias Made = Unmanaged<AnyObject>
  private typealias Failure = UnsafeMutablePointer<NSError?>

  static func swipe(
    on app: XCUIApplication, from start: CGVector, to end: CGVector, in seconds: Double = 0.3
  ) throws {
    let start = app.coordinate(withNormalizedOffset: start).screenPoint
    let end = app.coordinate(withNormalizedOffset: end).screenPoint
    let begin = 0.02
    let path = try make("XCPointerEventPath", "initForTouchAtPoint:offset:", as: Touch.self) {
      $0($1, $2, start, begin)
    }
    // The screen of a phone notices a finger sixty times in a second.
    let (move, moving) = try part("moveToPoint:atOffset:", of: path, as: Move.self)
    let steps = Int(seconds * 60)
    for step in 1...steps {
      let time = Double(step) / Double(steps)
      let way = pow(time, 1.5)
      let place = CGPoint(
        x: start.x + (end.x - start.x) * way, y: start.y + (end.y - start.y) * way)
      move(path, moving, place, begin + time * seconds)
    }
    let (lift, lifting) = try part("liftUpAtOffset:", of: path, as: Lift.self)
    lift(path, lifting, begin + seconds + 0.004)

    // A phone that opens has two screens. The points are those of an upright one.
    let screen = try know("displayID", of: know("screen", of: app)) as? Int ?? 0
    let upright = UIInterfaceOrientation.portrait.rawValue
    let event = try make(
      "XCSynthesizedEventRecord", "initWithName:displayID:interfaceOrientation:", as: Name.self
    ) {
      $0($1, $2, "swipe of a real finger", screen, upright)
    }
    let (add, adding) = try part("addPointerEventPath:", of: event, as: Add.self)
    add(event, adding, path)
    let (send, sending) = try part("synthesizeWithError:", of: event, as: Send.self)
    var error: NSError?
    if !send(event, sending, &error) { throw error ?? NoFinger(missing: "an answer") }
  }

  // MARK: What XCTest does not show

  private struct NoFinger: LocalizedError {
    let missing: String
    var errorDescription: String? { "XCTest has changed: \(missing) is missing" }
  }

  private static func make<Kind>(
    _ name: String, _ beginning: String, as kind: Kind.Type,
    _ begin: (Kind, AnyObject, Selector) -> Made
  ) throws -> AnyObject {
    guard let blank = (NSClassFromString(name) as AnyObject?)?
      .perform(NSSelectorFromString("alloc"))?.takeUnretainedValue()
    else { throw NoFinger(missing: name) }
    let (method, selector) = try part(beginning, of: blank, as: kind)
    return begin(method, blank, selector).takeRetainedValue()
  }

  private static func part<Kind>(
    _ name: String, of object: AnyObject, as _: Kind.Type
  ) throws -> (Kind, Selector) {
    let selector = NSSelectorFromString(name)
    guard object.responds(to: selector),
      let method = class_getMethodImplementation(type(of: object), selector)
    else { throw NoFinger(missing: name) }
    return (unsafeBitCast(method, to: Kind.self), selector)
  }

  private static func know(_ name: String, of object: Any) throws -> Any {
    guard let object = object as? NSObject, object.responds(to: NSSelectorFromString(name)),
      let value = object.value(forKey: name)
    else { throw NoFinger(missing: name) }
    return value
  }
}
