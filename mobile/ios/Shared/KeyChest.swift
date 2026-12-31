import Foundation
import Security

/// Where the keys of this device lie: in its keychain, for the app and for the
/// part that opens a notification before it is shown. They never leave the
/// device, not even with a backup.
enum KeyChest {
  struct Closed: LocalizedError {
    let status: OSStatus
    var errorDescription: String? { "keychain_\(status)" }
  }

  private static let place: [CFString: Any] = [
    kSecClass: kSecClassGenericPassword,
    kSecAttrService: "app.bluedeck.news",
    kSecAttrAccount: "keys",
  ]

  static func open() -> NewsKeys? {
    var found: CFTypeRef?
    let question = place.merging([kSecReturnData: true]) { own, _ in own }
    guard SecItemCopyMatching(question as CFDictionary, &found) == errSecSuccess,
      let kept = found as? Data
    else { return nil }
    return NewsKeys(kept: kept)
  }

  static func fill() throws -> NewsKeys {
    let keys = NewsKeys()
    empty()
    let entry = place.merging([
      kSecValueData: keys.kept,
      // A notification also comes while the phone is locked.
      kSecAttrAccessible: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
    ]) { own, _ in own }
    let status = SecItemAdd(entry as CFDictionary, nil)
    guard status == errSecSuccess else { throw Closed(status: status) }
    return keys
  }

  static func empty() {
    SecItemDelete(place as CFDictionary)
  }
}
