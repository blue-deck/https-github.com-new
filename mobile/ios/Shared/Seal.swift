import CryptoKit
import Foundation

/// What a notification says is sealed for this one device before it leaves
/// BlueDeck, in the way browsers use (RFC 8291). Apple carries it unread.
enum Seal {
  struct Broken: Error {}

  /// Salt, size of a record, and the public key of the sender with its length.
  private static let head = 16 + 4 + 1 + 65
  private static let tag = 16

  static func open(_ sealed: Data, with keys: NewsKeys) throws -> Data {
    let sealed = Data(sealed)
    guard sealed.count > head + tag, sealed[20] == 65 else { throw Broken() }
    let salt = sealed[..<16]
    let sender = sealed[21..<head]
    let content = sealed[head...]

    let shared = try keys.pair.sharedSecretFromKeyAgreement(
      with: P256.KeyAgreement.PublicKey(x963Representation: sender))
    let secret = shared.hkdfDerivedSymmetricKey(
      using: SHA256.self,
      salt: keys.auth,
      sharedInfo: Data("WebPush: info\0".utf8) + keys.pair.publicKey.x963Representation + sender,
      outputByteCount: 32)
    let derive = { (name: String, length: Int) in
      HKDF<SHA256>.deriveKey(
        inputKeyMaterial: secret,
        salt: salt,
        info: Data("Content-Encoding: \(name)\0".utf8),
        outputByteCount: length)
    }
    let box = try AES.GCM.SealedBox(
      nonce: AES.GCM.Nonce(data: derive("nonce", 12).withUnsafeBytes { Data($0) }),
      ciphertext: content.dropLast(tag),
      tag: content.suffix(tag))
    let text = try AES.GCM.open(box, using: derive("aes128gcm", 16))
    // A single record ends with the mark 2, and maybe with zeros behind it.
    guard let end = text.lastIndex(where: { $0 != 0 }), text[end] == 2 else { throw Broken() }
    return Data(text[..<end])
  }
}

/// The keys of this device. Only their public half ever leaves it.
struct NewsKeys {
  let pair: P256.KeyAgreement.PrivateKey
  let auth: Data

  init() {
    pair = P256.KeyAgreement.PrivateKey()
    auth = SymmetricKey(size: .bits128).withUnsafeBytes { Data($0) }
  }

  /// As they are kept: the secret of 16 bytes, then the private key.
  init?(kept: Data) {
    let kept = Data(kept)
    guard kept.count == 48,
      let pair = try? P256.KeyAgreement.PrivateKey(rawRepresentation: kept[16...])
    else { return nil }
    self.pair = pair
    auth = Data(kept[..<16])
  }

  var kept: Data { auth + pair.rawRepresentation }

  /// What BlueDeck needs to seal something for this device.
  var forBlueDeck: [String: String] {
    [
      "p256dh": pair.publicKey.x963Representation.base64URL,
      "auth": auth.base64URL,
    ]
  }
}

extension Data {
  var base64URL: String {
    base64EncodedString()
      .replacingOccurrences(of: "+", with: "-")
      .replacingOccurrences(of: "/", with: "_")
      .replacingOccurrences(of: "=", with: "")
  }

  init?(base64URL text: String) {
    let plain =
      text
      .replacingOccurrences(of: "-", with: "+")
      .replacingOccurrences(of: "_", with: "/")
    let missing = (4 - plain.count % 4) % 4
    self.init(base64Encoded: plain + String(repeating: "=", count: missing))
  }
}
