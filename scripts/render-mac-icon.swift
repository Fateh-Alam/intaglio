import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

// From the repository root:
// xcrun swift -O scripts/render-mac-icon.swift src-tauri/icons
let output = URL(fileURLWithPath: CommandLine.arguments.dropFirst().first ?? "src-tauri/icons", isDirectory: true)
let source = URL(fileURLWithPath: "src-tauri/icon-source.png")
guard let data = CGImageSourceCreateWithURL(source as CFURL, nil),
      let image = CGImageSourceCreateImageAtIndex(data, 0, nil) else {
    fatalError("Generate the Edgeprint master with node scripts/brand-assets.ts --mac first.")
}
let size = image.width
let colourSpace = CGColorSpace(name: CGColorSpace.sRGB)!
let alphaInfo = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)

func png(_ target: URL, pixels: Int) {
    let raster: CGImage
    if pixels == size {
        raster = image
    } else {
        let ctx = CGContext(data: nil, width: pixels, height: pixels, bitsPerComponent: 8,
                            bytesPerRow: pixels * 4, space: colourSpace, bitmapInfo: alphaInfo.rawValue)!
        ctx.interpolationQuality = .high
        ctx.draw(image, in: CGRect(x: 0, y: 0, width: pixels, height: pixels))
        raster = ctx.makeImage()!
    }
    let destination = CGImageDestinationCreateWithURL(target as CFURL, UTType.png.identifier as CFString, 1, nil)!
    CGImageDestinationAddImage(destination, raster, nil)
    precondition(CGImageDestinationFinalize(destination), "Could not write \(target.path)")
}

let scratch = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
let iconset = scratch.appendingPathComponent("Etch.iconset", isDirectory: true)
try FileManager.default.createDirectory(at: iconset, withIntermediateDirectories: true)
defer { try? FileManager.default.removeItem(at: scratch) }
for scale in [1, 2] {
    for dimension in [16, 32, 128, 256, 512] {
        let suffix = scale == 2 ? "@2x" : ""
        png(iconset.appendingPathComponent("icon_\(dimension)x\(dimension)\(suffix).png"), pixels: dimension * scale)
    }
}
let iconutil = Process()
iconutil.executableURL = URL(fileURLWithPath: "/usr/bin/iconutil")
iconutil.arguments = ["-c", "icns", "-o", output.appendingPathComponent("icon.icns").path, iconset.path]
try iconutil.run()
iconutil.waitUntilExit()
precondition(iconutil.terminationStatus == 0, "iconutil could not create the app icon")
for (file, pixels) in [("icon.png", 512), ("32x32.png", 32), ("64x64.png", 64), ("128x128.png", 128), ("128x128@2x.png", 256)] {
    png(output.appendingPathComponent(file), pixels: pixels)
}
