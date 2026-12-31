// Opens what the site has sealed, with the code of the app for iPhone. It is
// built and asked by tests/mobileSeal.test.mjs, one line of JSON at a time.

import Foundation

struct Question: Decodable {
  /// Kept keys, or nothing to get new ones.
  let keys: String?
  let sealed: String?
}

@main
struct Phone {
  static func main() throws {
    setvbuf(stdout, nil, _IOLBF, 0)
    while let line = readLine() {
      let question = try JSONDecoder().decode(Question.self, from: Data(line.utf8))
      let keys = question.keys.flatMap { Data(base64URL: $0) }.flatMap(NewsKeys.init(kept:))
      guard let keys else {
        let fresh = NewsKeys()
        try answer(fresh.forBlueDeck.merging(["keys": fresh.kept.base64URL]) { own, _ in own })
        continue
      }
      let sealed = Data(base64URL: question.sealed ?? "") ?? Data()
      let text = try? Seal.open(sealed, with: keys)
      let news = News([News.sealed: question.sealed ?? ""], keys: keys)
      try answer([
        "text": text.map { String(decoding: $0, as: UTF8.self) } ?? "",
        "title": news?.title ?? "",
        "link": news?.link ?? "",
      ])
    }
  }

  static func answer(_ value: [String: String]) throws {
    print(String(decoding: try JSONEncoder().encode(value), as: UTF8.self))
  }
}
