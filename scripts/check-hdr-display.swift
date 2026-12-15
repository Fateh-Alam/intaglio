import AppKit
import CoreImage
import Metal
import QuartzCore

// Render the two levels produced by Silvergrain's opt-in Metal export test.
// This checks OS presentation and available headroom, not measured luminance.
guard CommandLine.arguments.count == 2,
      let image = CIImage(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])),
      image.extent.size == CGSize(width: 2, height: 1),
      let space = CGColorSpace(name: CGColorSpace.extendedLinearSRGB),
      let gpu = MTLCreateSystemDefaultDevice(), let queue = gpu.makeCommandQueue()
else { fatalError("Expected the 2 × 1 Silvergrain PQ proof and a Metal display") }

let ci = CIContext(mtlDevice: gpu, options: [.workingColorSpace: space])
var levels = [Float](repeating: 0, count: 8)
ci.render(image, toBitmap: &levels, rowBytes: 32, bounds: image.extent, format: .RGBAf, colorSpace: space)
print("Decoded linear values", levels)
let ratio = levels[4] / levels[0]
guard levels.allSatisfy({ $0.isFinite }), levels[0] > 0, abs(ratio - 2) < 0.05 else {
    print("Could not recover both PQ levels with Core Image")
    exit(1)
}

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
app.finishLaunching()
guard let screen = NSScreen.main else { exit(1) }
let available = screen.visibleFrame
let frame = CGRect(x: available.maxX - 76, y: available.minY + 12, width: 64, height: 32)
let panel = NSPanel(contentRect: frame, styleMask: [.borderless, .nonactivatingPanel],
                    backing: .buffered, defer: false, screen: screen)
panel.ignoresMouseEvents = true
panel.hidesOnDeactivate = false
panel.isReleasedWhenClosed = false
panel.level = .floating
panel.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .transient]
let layer = CAMetalLayer()
layer.device = gpu
layer.pixelFormat = .rgba16Float
layer.colorspace = space
layer.wantsExtendedDynamicRangeContent = true
layer.framebufferOnly = false
layer.contentsScale = screen.backingScaleFactor
layer.drawableSize = CGSize(width: 128, height: 64)
let view = NSView(frame: CGRect(origin: .zero, size: frame.size))
view.layer = layer
view.wantsLayer = true
panel.contentView = view
layer.frame = view.bounds
print(screen.localizedName, "Initial EDR", screen.maximumExtendedDynamicRangeColorComponentValue,
      "Potential", screen.maximumPotentialExtendedDynamicRangeColorComponentValue)
panel.orderFrontRegardless()
var peak: CGFloat = 1
var frames = 0
var visible = 0
// Match diffuse white to display reference white while preserving the encoded ratio.
let normalized = image.applyingFilter("CIExposureAdjust", parameters: [kCIInputEVKey: -log2(levels[0])])
let proof = normalized.samplingNearest().transformed(by: CGAffineTransform(scaleX: 64, y: 64))
for _ in 0..<60 {
    guard let drawable = layer.nextDrawable(), let buffer = queue.makeCommandBuffer() else { break }
    ci.render(proof, to: drawable.texture, commandBuffer: buffer, bounds: proof.extent, colorSpace: space)
    buffer.present(drawable)
    buffer.commit()
    buffer.waitUntilCompleted()
    if buffer.status != .completed { break }
    frames += 1
    let until = Date(timeIntervalSinceNow: 0.05)
    while let event = app.nextEvent(matching: .any, until: until, inMode: .default, dequeue: true) {
        app.sendEvent(event)
        if Date() >= until { break }
    }
    app.updateWindows()
    if panel.occlusionState.contains(.visible) {
        visible += 1
        peak = max(peak, (panel.screen ?? screen).maximumExtendedDynamicRangeColorComponentValue)
    }
}
panel.close()
print("Frames", frames, "visible", visible, "decoded ratio", ratio, "peak system EDR", peak)
exit(frames == 60 && peak >= 2 ? 0 : 2)
