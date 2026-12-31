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
  private var later: DispatchWorkItem?

  override init(frame: CGRect) {
    super.init(frame: frame)
    backgroundColor = .header
    turning.color = .white
    title.text = String(localized: "No connection")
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
    saysOffline = false
    words.isHidden = true
    // Most of the time the page is quicker, and nothing has to turn.
    later?.cancel()
    let turn = DispatchWorkItem { [weak self] in self?.turning.startAnimating() }
    later = turn
    DispatchQueue.main.asyncAfter(deadline: .now() + 1.2, execute: turn)
  }

  func sayOffline() {
    stopTurning()
    alpha = 1
    isHidden = false
    saysOffline = true
    words.isHidden = false
    UIAccessibility.post(notification: .screenChanged, argument: title)
  }

  /// The page is there.
  func lift() {
    stopTurning()
    saysOffline = false
    guard !isHidden, alpha == 1 else { return }
    UIView.animate(withDuration: 0.25) {
      self.alpha = 0
    } completion: { _ in
      self.isHidden = !self.saysOffline
    }
  }

  private func stopTurning() {
    later?.cancel()
    turning.stopAnimating()
  }
}

extension UIFont {
  fileprivate var bold: UIFont {
    fontDescriptor.withSymbolicTraits(.traitBold).map { UIFont(descriptor: $0, size: 0) } ?? self
  }
}
