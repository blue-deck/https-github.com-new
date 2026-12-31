import XCTest

/// A finger that swipes like a real one: it gets faster, and is lifted while it
/// still moves. The one XCTest offers stops first. From iOS 26 on that counts
/// as having thought better of it, and the page before does not come: in Safari
/// just the same. XCTest keeps the parts for such a path to itself. They are
/// for the trials only and never in the app.
@MainActor
enum RealFinger {
  private typealias Begin = @convention(c) (AnyObject, Selector, CGPoint, Double) -> Unmanaged<
    AnyObject
  >
  private typealias Move = @convention(c) (AnyObject, Selector, CGPoint, Double) -> Void
  private typealias Lift = @convention(c) (AnyObject, Selector, Double) -> Void
  private typealias Name = @convention(c) (AnyObject, Selector, NSString, Int) -> Unmanaged<
    AnyObject
  >
  private typealias Add = @convention(c) (AnyObject, Selector, AnyObject) -> Void
  private typealias Send = @convention(c) (
    AnyObject, Selector, UnsafeMutablePointer<NSError?>
  ) -> Bool

  static func swipe(from start: CGPoint, to end: CGPoint, in seconds: Double = 0.3) throws {
    let touch = 0.02
    let blank = try new("XCPointerEventPath")
    let (begin, beginning) = try part("initForTouchAtPoint:offset:", of: blank, as: Begin.self)
    let path = begin(blank, beginning, start, touch).takeRetainedValue()

    // The screen of a phone notices a finger sixty times in a second.
    let (move, moving) = try part("moveToPoint:atOffset:", of: path, as: Move.self)
    let steps = Int(seconds * 60)
    for step in 1...steps {
      let time = Double(step) / Double(steps)
      let way = pow(time, 1.5)
      let place = CGPoint(
        x: start.x + (end.x - start.x) * way, y: start.y + (end.y - start.y) * way)
      move(path, moving, place, touch + time * seconds)
    }
    let (lift, lifting) = try part("liftUpAtOffset:", of: path, as: Lift.self)
    lift(path, lifting, touch + seconds + 0.004)

    let empty = try new("XCSynthesizedEventRecord")
    let (name, naming) = try part(
      "initWithName:interfaceOrientation:", of: empty, as: Name.self)
    let upright = UIInterfaceOrientation.portrait.rawValue
    let event = name(empty, naming, "swipe of a real finger", upright).takeRetainedValue()
    let (add, adding) = try part("addPointerEventPath:", of: event, as: Add.self)
    add(event, adding, path)
    let (send, sending) = try part("synthesizeWithError:", of: event, as: Send.self)
    var error: NSError?
    if !send(event, sending, &error) { throw error ?? NoFinger(missing: "an answer") }
  }

  private struct NoFinger: LocalizedError {
    let missing: String
    var errorDescription: String? { "XCTest has changed: \(missing) is missing" }
  }

  private static func new(_ name: String) throws -> AnyObject {
    guard let kind = NSClassFromString(name) as AnyObject?,
      let blank = kind.perform(NSSelectorFromString("alloc"))
    else { throw NoFinger(missing: name) }
    return blank.takeUnretainedValue()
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
}
