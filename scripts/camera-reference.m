// Test-only bridge. Link the same Objective-C decoder as the desktop build.
#import <AVFoundation/AVFoundation.h>
#import <ImageIO/ImageIO.h>

typedef void (*Sink)(void *, const void *, size_t);
int sg_depth(const uint8_t *, size_t, void *, Sink);
int sg_develop(const uint8_t *, size_t, float, float, float, uint8_t, void *, Sink);

static void append(void *ctx, const void *p, size_t len) {
    [(__bridge NSMutableData *)ctx appendBytes:p length:len];
}

// Read the corresponding AVFoundation plane independently of the CIImage
// extraction under test. Compare every output sample, including row order.
static int compareDepth(NSData *source, NSMutableData *output) {
    int code = sg_depth(source.bytes, source.length, (__bridge void *)output, append);
    if (code) return code;
    CGImageSourceRef image = CGImageSourceCreateWithData((__bridge CFDataRef)source, NULL);
    if (!image) return 11;
    NSDictionary *properties = CFBridgingRelease(CGImageSourceCopyPropertiesAtIndex(image, 0, NULL));
    NSDictionary *aux = CFBridgingRelease(CGImageSourceCopyAuxiliaryDataInfoAtIndex(image, 0, kCGImageAuxiliaryDataTypeDisparity));
    if (!aux) aux = CFBridgingRelease(CGImageSourceCopyAuxiliaryDataInfoAtIndex(image, 0, kCGImageAuxiliaryDataTypeDepth));
    CFRelease(image);
    if (!aux) return 12;
    AVDepthData *depth = [AVDepthData depthDataFromDictionaryRepresentation:aux error:nil];
    int orientation = [properties[(__bridge id)kCGImagePropertyOrientation] intValue] ?: 1;
    depth = [depth depthDataByApplyingExifOrientation:orientation];
    depth = [depth depthDataByConvertingToDepthDataType:kCVPixelFormatType_DisparityFloat32];
    if (!depth) return 13;
    CVPixelBufferRef buffer = depth.depthDataMap;
    size_t w = CVPixelBufferGetWidth(buffer), h = CVPixelBufferGetHeight(buffer);
    const uint32_t *wh = output.bytes;
    if (output.length != 8 + w*h || wh[0] != w || wh[1] != h) return 14;
    if (CVPixelBufferLockBaseAddress(buffer, kCVPixelBufferLock_ReadOnly)) return 15;
    const float *values = CVPixelBufferGetBaseAddress(buffer);
    size_t stride = CVPixelBufferGetBytesPerRow(buffer) / sizeof(float);
    float lo = INFINITY, hi = -INFINITY;
    size_t valid = 0;
    for (size_t y = 0; y < h; y++) for (size_t x = 0; x < w; x++) {
        float v = values[y * stride + x];
        if (isfinite(v) && v > 0) { lo = fminf(lo, v); hi = fmaxf(hi, v); valid++; }
    }
    const uint8_t *map = (const uint8_t *)output.bytes + 8;
    int maxDelta = 0;
    double delta = 0;
    if (hi > lo) for (size_t y = 0; y < h; y++) for (size_t x = 0; x < w; x++) {
        float v = values[y * stride + x];
        int expected = isfinite(v) && v > 0 ? (int)lroundf(255 * (v - lo) / (hi - lo)) : 0;
        int difference = abs(expected - map[y * w + x]);
        delta += difference;
        if (difference > maxDelta) maxDelta = difference;
    }
    CVPixelBufferUnlockBaseAddress(buffer, kCVPixelBufferLock_ReadOnly);
    if (!(hi > lo)) return 16;
    fprintf(stderr, "AVDepthData %zux%zu, EXIF %d, %zu positive values. Mean absolute error %.6f, max %d/255.\n",
            w, h, orientation, valid, delta / (w * h), maxDelta);
    return maxDelta > 1 ? 17 : 0;
}

int main(int argc, const char *argv[]) {
    @autoreleasepool {
        if (argc != 3 && argc != 6) return 64;
        NSData *source = [NSData dataWithContentsOfFile:@(argv[1]) options:NSDataReadingMappedIfSafe error:nil];
        if (!source) return 66;
        NSMutableData *output = [NSMutableData data];
        int status = argc == 3 ? compareDepth(source, output) :
            sg_develop(source.bytes, source.length, 0, atof(argv[3]), atof(argv[4]), atoi(argv[5]),
                       (__bridge void *)output, append);
        if (status) return status;
        return [output writeToFile:@(argv[2]) atomically:YES] ? 0 : 74;
    }
}
