// Build opaque AppIcon renditions from the same bundled crest as on Android.
import Foundation
import AppKit

let source = NSImage(contentsOfFile: CommandLine.arguments[1])!
let destination = URL(fileURLWithPath: CommandLine.arguments[2], isDirectory: true)
let image = source.cgImage(forProposedRect: nil, context: nil, hints: nil)!
var icons: [[String:String]] = []
for (size, scale) in [(20,2),(20,3),(29,2),(29,3),(40,2),(40,3),(60,2),(60,3),(1024,1)] {
    let pixels = size * scale
    let name = "icon-\(size)-\(scale).png"
    let canvas = CGContext(data: nil, width: pixels, height: pixels, bitsPerComponent: 8,
                           bytesPerRow: pixels * 4, space: CGColorSpaceCreateDeviceRGB(),
                           bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
    let frame = CGRect(x: 0, y: 0, width: CGFloat(pixels), height: CGFloat(pixels))
    canvas.setFillColor(CGColor(gray: 1, alpha: 1))
    canvas.fill(frame)
    canvas.interpolationQuality = .high
    let inset = CGFloat(pixels) * 0.075
    canvas.draw(image, in: frame.insetBy(dx: inset, dy: inset))
    let png = NSBitmapImageRep(cgImage: canvas.makeImage()!).representation(using: .png, properties: [:])!
    try png.write(to: destination.appendingPathComponent(name))
    icons.append(["filename":name,"idiom":size == 1024 ? "ios-marketing" : "iphone",
                  "size":"\(size)x\(size)","scale":"\(scale)x"])
}
let catalog: [String:Any] = ["images":icons,"info":["version":1, "author":"xcode"]]
try JSONSerialization.data(withJSONObject: catalog).write(to: destination.appendingPathComponent("Contents.json"))
