import UIKit

/// What stands in front of the first page: at first the same picture as while
/// the app starts, and a few words should there be no connection.
final class CoverView: UIView {
  var onRetry: () -> Void = {}
  private(set) var saysOffline = false

  private let logo = UIImageView(image: UIImage(named: "LaunchLogo"))
  private let turning = UIActivityIndicatorView(style: .medium)
  private let title = UILabel()
  private let text = UILabel()
  private let retry = UIButton(type: .system)
  private lazy var words = UIStackView(arrangedSubviews: [title, text, retry])
  private var later: [DispatchWorkItem] = []

  override init(frame: CGRect) {
    super.init(frame: frame)
    backgroundColor = .header
    // Whoever has the screen read out hears nothing of what lies behind.
    accessibilityViewIsModal = true
    accessibilityIdentifier = "cover"
    turning.color = .white
    title.font = .preferredFont(forTextStyle: .title2).bold
    text.text = String(
      localized: "BlueDeck needs the internet the first time. It opens by itself once you are connected.")
    text.font = .preferredFont(forTextStyle: .body)
    text.textColor = .white.withAlphaComponent(0.8)
    for label in [title, text] {
      label.numberOfLines = 0
      label.textAlignment = .center
      label.adjustsFontForContentSizeCategory = true
    }
    title.textColor = .white
    var look = UIButton.Configuration.filled()
    look.title = String(localized: "Try again")
    look.baseBackgroundColor = .white
    look.baseForegroundColor = .header
    look.contentInsets = .init(top: 12, leading: 28, bottom: 12, trailing: 28)
    retry.configuration = look
    retry.addAction(UIAction { [weak self] _ in self?.onRetry() }, for: .primaryActionTriggered)

    words.axis = .vertical
    words.alignment = .center
    words.spacing = 10
    words.setCustomSpacing(24, after: text)
    words.isHidden = true
    for part in [logo, turning, words] {
      part.translatesAutoresizingMaskIntoConstraints = false
      addSubview(part)
    }
    NSLayoutConstraint.activate([
      // Exactly where the picture of the start has it.
      logo.centerXAnchor.constraint(equalTo: centerXAnchor),
      logo.centerYAnchor.constraint(equalTo: centerYAnchor),
      turning.centerXAnchor.constraint(equalTo: centerXAnchor),
      turning.topAnchor.constraint(equalTo: logo.bottomAnchor, constant: 36),
      words.topAnchor.constraint(equalTo: logo.bottomAnchor, constant: 36),
      words.centerXAnchor.constraint(equalTo: centerXAnchor),
      words.widthAnchor.constraint(lessThanOrEqualToConstant: 340),
      words.leadingAnchor.constraint(greaterThanOrEqualTo: leadingAnchor, constant: 28),
    ])
  }

  required init?(coder: NSCoder) { fatalError("There is no storyboard.") }

  func wait() {
    stopWaiting()
    saysOffline = false
    words.isHidden = true
    // Most of the time the page is quicker, and nothing has to turn.
    after(1.2) { $0.turning.startAnimating() }
    // At sea it can take minutes. The page may still come while this is said.
    after(15) { $0.say(String(localized: "Weak connection")) }
  }

  func sayOffline() {
    saysOffline = true
    say(String(localized: "No connection"))
  }

  private func say(_ what: String) {
    stopWaiting()
    title.text = what
    alpha = 1
    isHidden = false
    words.isHidden = false
    UIAccessibility.post(notification: .screenChanged, argument: title)
  }

  /// The page is there.
  func lift() {
    stopWaiting()
    saysOffline = false
    guard !isHidden, alpha == 1 else { return }
    UIView.animate(withDuration: 0.25) {
      self.alpha = 0
    } completion: { _ in
      self.isHidden = !self.saysOffline
    }
  }

  private func after(_ seconds: Double, _ work: @escaping (CoverView) -> Void) {
    let item = DispatchWorkItem { [weak self] in
      if let self { work(self) }
    }
    later.append(item)
    DispatchQueue.main.asyncAfter(deadline: .now() + seconds, execute: item)
  }

  private func stopWaiting() {
    later.forEach { $0.cancel() }
    later = []
    turning.stopAnimating()
  }
}

extension UIFont {
  fileprivate var bold: UIFont {
    fontDescriptor.withSymbolicTraits(.traitBold).map { UIFont(descriptor: $0, size: 0) } ?? self
  }
}
