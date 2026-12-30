import UIKit
import CoreText
for path in CommandLine.arguments.dropFirst() {
  let url = URL(fileURLWithPath: path) as CFURL
  print("== \(path)")
  var error: Unmanaged<CFError>?
  let ok = CTFontManagerRegisterFontsForURL(url, .process, &error)
  print("registered \(ok) \(error.map { "\($0.takeRetainedValue())" } ?? "")")
  let described = CTFontManagerCreateFontDescriptorsFromURL(url) as? [CTFontDescriptor] ?? []
  print("descriptors \(described.map { CTFontDescriptorCopyAttribute($0, kCTFontNameAttribute) as? String ?? "-" })")
  let cg = CGDataProvider(url: url).flatMap { CGFont($0) }
  let name = cg?.postScriptName as String? ?? "-"
  print("cgfont \(name)")
  let font = UIFont(name: name, size: 20)
  print("uifont \(font.map { "\($0.fontName) / \($0.familyName) / \(UIFont.fontNames(forFamilyName: $0.familyName))" } ?? "nil")")
  for candidate in [font, UIFont.systemFont(ofSize: 20)].compactMap({ $0 }) {
    let line = CTLineCreateWithAttributedString(NSAttributedString(string: "\u{E000}", attributes: [.font: candidate]))
    for run in CTLineGetGlyphRuns(line) as! [CTRun] {
      let used = (CTRunGetAttributes(run) as NSDictionary)[kCTFontAttributeName] as! CTFont
      var glyph = CGGlyph(); CTRunGetGlyphs(run, CFRange(location: 0, length: 1), &glyph)
      print("asked \(candidate.fontName) drawn with \(CTFontCopyPostScriptName(used)) glyph \(glyph) width \(CTLineGetTypographicBounds(line, nil, nil, nil))")
    }
  }
}
