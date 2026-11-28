import CoreGraphics
import Foundation
import ImageIO
import UniformTypeIdentifiers

// From the repository root:
// xcrun swift -O scripts/render-mac-icon.swift src-tauri/icons
let output = URL(fileURLWithPath: CommandLine.arguments.dropFirst().first ?? "src-tauri/icons", isDirectory: true)
let size = 1024
let colourSpace = CGColorSpace(name: CGColorSpace.sRGB)!

func unit(_ n: Float) -> Float { min(1, max(0, n)) }

func film(_ x: Float, _ y: Float, radius: Float, phase: Float) -> Float {
    let yy = y * 1.17
    let a = atan2(yy, x)
    let shape = 1 + 0.095 * sin(2 * a + phase) + 0.052 * sin(3 * a - phase)
    return hypot(x, yy) - radius * shape
}

var bytes = [UInt8](repeating: 0, count: size * size * 4)
for row in 0..<size {
    let y = (Float(row) + 0.5) / Float(size) - 0.5
    for column in 0..<size {
        let x = (Float(column) + 0.5) / Float(size) - 0.5
        let sx = abs(x) / 0.415
        let sy = abs(y) / 0.415
        let outline = (pow(sx, 5.2) + pow(sy, 5.2))
        let distance = (pow(outline, 1.0 / 5.2) - 1) * 0.415
        let alpha = unit(0.5 - distance * Float(size))
        if alpha == 0 { continue }

        let pool = exp(-10 * hypot(x + 0.17, (y + 0.22) * 0.76))
        let edge = exp(-abs(distance + 0.0042) * 160)
        let edgeLight = unit(0.48 - y + x * 0.45)
        let reflected = exp(-18 * abs(y - 0.13 + 0.23 * x)) * exp(-5 * abs(x + 0.04)) *
            pow(0.5 + 0.5 * sin(108 * y + 18 * x), 5)
        let a = film(x + 0.123, y + 0.02, radius: 0.201, phase: 0.55)
        let b = film(x - 0.119, y - 0.031, radius: 0.139, phase: 3.07)
        let join = max(0, 0.083 - abs(a - b)) / 0.083
        let shape = min(a, b) - join * join * 0.083 * 0.25
        let bead = film(x - 0.255, y + 0.103, radius: 0.042, phase: 1.1)
        let d = min(shape, bead)
        let rim = exp(-116 * abs(d))
        let innerRim = exp(-161 * abs(d + 0.011))
        let halo = exp(-47 * abs(d))
        let phase = 16 * x - 12 * y + 0.7 * sin(15 * y)
        let glint = pow(0.5 + 0.5 * cos(phase), 3)
        let metal = rim * (0.36 + 0.44 * glint) + halo * 0.094 + innerRim * 0.095
        let red = 0.051 + pool * 0.079 + edge * 0.095 * edgeLight + reflected * 0.08 + metal * 0.91
        let green = 0.047 + pool * 0.059 + edge * 0.078 * edgeLight + reflected * 0.054 + metal * (0.56 + 0.14 * glint)
        let blue = 0.046 + pool * 0.043 + edge * 0.062 * edgeLight + reflected * 0.031 + metal * (0.32 + 0.24 * glint)
        let index = (row * size + column) * 4
        bytes[index] = UInt8((unit(red) * alpha * 255).rounded())
        bytes[index + 1] = UInt8((unit(green) * alpha * 255).rounded())
        bytes[index + 2] = UInt8((unit(blue) * alpha * 255).rounded())
        bytes[index + 3] = UInt8((alpha * 255).rounded())
    }
}

let alphaInfo = CGBitmapInfo(rawValue: CGImageAlphaInfo.premultipliedLast.rawValue)
let image = CGImage(width: size, height: size, bitsPerComponent: 8, bitsPerPixel: 32, bytesPerRow: size * 4,
                    space: colourSpace, bitmapInfo: alphaInfo,
                    provider: CGDataProvider(data: Data(bytes) as CFData)!, decode: nil,
                    shouldInterpolate: true, intent: .defaultIntent)!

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
