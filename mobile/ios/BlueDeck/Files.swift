import QuickLook
import UIKit
import WebKit

/// Files that BlueDeck hands over: the PDF of a report, a document of a yacht.
/// Each opens in the viewer of iOS, where it can be kept, printed or sent.
final class Files: NSObject {
  private weak var window: UIViewController?
  private var places: [WKDownload: URL] = [:]
  private var shown: URL?

  init(on window: UIViewController) {
    self.window = window
  }

  /// Nothing private stays behind; also after the app was stopped meanwhile.
  static func forgetOld() {
    try? FileManager.default.removeItem(at: folder)
  }

  private static let folder = FileManager.default.temporaryDirectory
    .appending(path: "files", directoryHint: .isDirectory)

  /// Documents have a place of their own, to which only a fresh link leads.
  static func isStored(_ url: URL) -> Bool {
    url.path.contains("/storage/v1/object/")
  }

  private func show(_ file: URL) {
    guard let window else { return }
    shown = file
    if QLPreviewController.canPreview(file as NSURL) {
      let viewer = QLPreviewController()
      viewer.dataSource = self
      viewer.delegate = self
      window.present(viewer, animated: true)
      return
    }
    let sheet = UIActivityViewController(activityItems: [file], applicationActivities: nil)
    sheet.completionWithItemsHandler = { [weak self] _, _, _, _ in self?.forgetShown() }
    // On an iPad it has to come from somewhere.
    sheet.popoverPresentationController?.sourceView = window.view
    sheet.popoverPresentationController?.sourceRect = CGRect(
      x: window.view.bounds.midX, y: window.view.bounds.midY, width: 0, height: 0)
    sheet.popoverPresentationController?.permittedArrowDirections = []
    window.present(sheet, animated: true)
  }

  private func forgetShown() {
    if let shown { try? FileManager.default.removeItem(at: shown.deletingLastPathComponent()) }
    shown = nil
  }
}

extension Files: WKDownloadDelegate {
  func download(
    _ download: WKDownload,
    decideDestinationUsing _: URLResponse,
    suggestedFilename name: String,
    completionHandler: @escaping (URL?) -> Void
  ) {
    // Every file has a folder of its own, so that it keeps its name.
    let folder = Self.folder.appending(path: UUID().uuidString, directoryHint: .isDirectory)
    try? FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
    let safe = (name as NSString).lastPathComponent
    let place = folder.appending(path: safe.isEmpty ? "BlueDeck" : safe)
    places[download] = place
    completionHandler(place)
  }

  func downloadDidFinish(_ download: WKDownload) {
    if let place = places.removeValue(forKey: download) { show(place) }
  }

  func download(_ download: WKDownload, didFailWithError _: Error, resumeData _: Data?) {
    places.removeValue(forKey: download)
    let note = UIAlertController(
      title: String(localized: "The file could not be opened"),
      message: String(localized: "Check your connection and try again."),
      preferredStyle: .alert)
    note.addAction(UIAlertAction(title: String(localized: "OK"), style: .default))
    window?.present(note, animated: true)
  }
}

extension Files: QLPreviewControllerDataSource, QLPreviewControllerDelegate {
  func numberOfPreviewItems(in _: QLPreviewController) -> Int { shown == nil ? 0 : 1 }

  func previewController(_: QLPreviewController, previewItemAt _: Int) -> QLPreviewItem {
    (shown ?? Self.folder) as NSURL
  }

  func previewControllerDidDismiss(_: QLPreviewController) { forgetShown() }
}
