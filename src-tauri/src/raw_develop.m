// Local, deterministic RAW development. Camera support comes from macOS.
#import <CoreImage/CoreImage.h>
#import <Metal/Metal.h>
#import <ImageIO/ImageIO.h>

// Only newer Core Image decoders expose these optional controls. Check
// availability on the decoder itself, including on earlier macOS SDKs.
@protocol SGHighlightRecovery
- (BOOL)isHighlightRecoverySupported;
- (void)setHighlightRecoveryEnabled:(BOOL)enabled;
@end

typedef void (*Sink)(void *, const void *, size_t);
int sg_develop(const uint8_t *bytes, size_t length, float exposure, float temperature,
               float tint, uint8_t options, void *ctx, Sink sink) {
    @autoreleasepool {
        @try {
            if (@available(macOS 12.0, *)) {
                NSData *data = [NSData dataWithBytesNoCopy:(void *)bytes length:length freeWhenDone:NO];
                CIRAWFilter *filter = [CIRAWFilter filterWithImageData:data identifierHint:nil];
                // Nikon NEFs can be identified as TIFF. Without the camera
                // hint Core Image silently develops the 160 x 120 thumbnail.
                if (!filter.decoderVersion.length) {
                    CGImageSourceRef source=CGImageSourceCreateWithData((__bridge CFDataRef)data,NULL);
                    if (!source) return 1;
                    NSDictionary *info=CFBridgingRelease(CGImageSourceCopyPropertiesAtIndex(source,0,NULL));
                    CFRelease(source);
                    NSString *make=info[(__bridge id)kCGImagePropertyTIFFDictionary][(__bridge id)kCGImagePropertyTIFFMake];
                    if ([make.uppercaseString hasPrefix:@"NIKON"])
                        filter=[CIRAWFilter filterWithImageData:data identifierHint:@"com.nikon.raw-image"];
                }
                if (!filter.decoderVersion.length || MAX(filter.nativeSize.width,filter.nativeSize.height)<512) return 1;
                filter.draftModeEnabled = (options & 1) != 0;
                if (options & 6) {
                    id<SGHighlightRecovery> controls = (id)filter;
                    if (![filter respondsToSelector:@selector(isHighlightRecoverySupported)] ||
                        ![filter respondsToSelector:@selector(setHighlightRecoveryEnabled:)] ||
                        ![controls isHighlightRecoverySupported]) return 7;
                    [controls setHighlightRecoveryEnabled:(options & 2) != 0];
                }
                filter.exposure = exposure;
                filter.boostAmount = 0;
                filter.boostShadowAmount = 0;
                if (filter.isLocalToneMapSupported) filter.localToneMapAmount = 0;
                if (filter.isSharpnessSupported) filter.sharpnessAmount = 0;
                if (filter.isLuminanceNoiseReductionSupported) filter.luminanceNoiseReductionAmount = 0;
                if (temperature > 0) {
                    filter.neutralTemperature = temperature;
                    filter.neutralTint = tint;
                }
                CIImage *output = filter.outputImage;
                if (!output) return 1;
                CGRect bounds = CGRectIntegral(output.extent);
                if (!isfinite(bounds.size.width) || !isfinite(bounds.size.height) ||
                    bounds.size.width < 1 || bounds.size.height < 1 ||
                    bounds.size.width * bounds.size.height > 120000000) return 2;
                static CIContext *processor;
                static dispatch_once_t once;
                dispatch_once(&once, ^{
                    id<MTLDevice> gpu = MTLCreateSystemDefaultDevice();
                    if (gpu) processor = [CIContext contextWithMTLDevice:gpu options:@{kCIContextCacheIntermediates:@NO}];
                });
                if (!processor) return 3;
                size_t w = bounds.size.width, h = bounds.size.height;
                CGColorSpaceRef space = CGColorSpaceCreateWithName(kCGColorSpaceLinearSRGB);
                // CGImage guarantees top-down rows, independent of CI's bottom-up coordinates.
                CGImageRef rendered = [processor createCGImage:output fromRect:bounds format:kCIFormatRGBA16 colorSpace:space];
                CGColorSpaceRelease(space);
                if (!rendered) return 4;
                const size_t stride = CGImageGetBytesPerRow(rendered);
                const CGBitmapInfo layout = CGImageGetBitmapInfo(rendered);
                CFDataRef frame = CGDataProviderCopyData(CGImageGetDataProvider(rendered));
                const int alpha = layout & kCGBitmapAlphaInfoMask;
                const BOOL valid = frame && CGImageGetBitsPerPixel(rendered)==64 &&
                    stride >= 8*w && (size_t)CFDataGetLength(frame)>=stride*h &&
                    (alpha==kCGImageAlphaPremultipliedLast || alpha==kCGImageAlphaNoneSkipLast || alpha==kCGImageAlphaLast);
                CGImageRelease(rendered);
                if (!valid) { if(frame)CFRelease(frame); return 40+alpha; }
                NSDictionary *meta = filter.properties;
                NSDictionary *exif = meta[(__bridge id)kCGImagePropertyExifDictionary];
                NSDictionary *tiff = meta[(__bridge id)kCGImagePropertyTIFFDictionary];
                NSArray *iso=exif[@"ISOSpeedRatings"];
                NSDictionary *header=@{
                    @"width":@(w), @"height":@(h), @"version":filter.decoderVersion ?: @"Apple RAW",
                    @"temperature":@(filter.neutralTemperature), @"tint":@(filter.neutralTint), @"orientation":@(filter.orientation), @"metadata":@{
                        @"cameraMake":tiff[@"Make"] ?: NSNull.null, @"cameraModel":tiff[@"Model"] ?: NSNull.null,
                        @"iso":[iso isKindOfClass:NSArray.class] && iso.count ? iso[0] : NSNull.null,
                        @"shutterSeconds":exif[@"ExposureTime"] ?: NSNull.null, @"aperture":exif[@"FNumber"] ?: NSNull.null,
                        @"focalLengthMm":exif[@"FocalLength"] ?: NSNull.null, @"capturedAt":exif[@"DateTimeOriginal"] ?: NSNull.null
                    }
                };
                NSData *json=[NSJSONSerialization dataWithJSONObject:header options:0 error:nil];
                if (!json) { CFRelease(frame); return 5; }
                uint32_t size=(uint32_t)json.length;
                sink(ctx,&size,4); sink(ctx,json.bytes,json.length);
                if (size&1) sink(ctx,"\0",1);
                NSMutableData *row=[NSMutableData dataWithLength:6*w];
                uint16_t *out=row.mutableBytes;
                bool bigEndian=(layout & kCGBitmapByteOrderMask)==kCGBitmapByteOrder16Big;
                for (size_t y=0;y<h;y++){
                    const uint16_t *in=(const uint16_t *)(CFDataGetBytePtr(frame)+stride*y);
                    for (size_t x=0;x<w;x++) for (size_t k=0;k<3;k++)
                        out[x*3+k]=bigEndian ? CFSwapInt16BigToHost(in[4*x+k]) : in[4*x+k];
                    sink(ctx,out,6*w);
                }
                CFRelease(frame);
                return 0;
            }
            return 1;
        } @catch (NSException *exception) { return 6; }
    }
}

// The camera may have recorded distances or their reciprocals. Read only
// auxiliary depth planes, never the colour image or a segmentation matte.
int sg_depth(const uint8_t *bytes, size_t length, void *ctx, Sink sink) {
    @autoreleasepool {
        @try {
            NSData *data = [NSData dataWithBytesNoCopy:(void *)bytes length:length freeWhenDone:NO];
            NSDictionary *options = @{kCIImageAuxiliaryDisparity:@YES, kCIImageApplyOrientationProperty:@YES};
            CIImage *field = [CIImage imageWithData:data options:options];
            BOOL disparity = field.depthData != nil;
            if (!disparity) {
                options = @{kCIImageAuxiliaryDepth:@YES, kCIImageApplyOrientationProperty:@YES};
                field = [CIImage imageWithData:data options:options];
            }
            if (!field.depthData) return 1;
            CGRect bounds = CGRectIntegral(field.extent);
            if (!isfinite(bounds.size.width) || !isfinite(bounds.size.height) ||
                bounds.size.width < 1 || bounds.size.height < 1 ||
                bounds.size.width * bounds.size.height > 16000000) return 2;
            size_t w = bounds.size.width, h = bounds.size.height;
            NSMutableData *buffer = [NSMutableData dataWithLength:w*h*sizeof(float)];
            CIContext *processor = [CIContext contextWithOptions:@{kCIContextWorkingColorSpace:NSNull.null}];
            [processor render:field toBitmap:buffer.mutableBytes rowBytes:w*sizeof(float) bounds:bounds
                     format:kCIFormatRf colorSpace:nil];
            float *pixels = buffer.mutableBytes;
            float lo=INFINITY, hi=-INFINITY;
            for (size_t i=0; i<w*h; i++) {
                if (!isfinite(pixels[i]) || pixels[i]<=0) { pixels[i]=0; continue; }
                if (!disparity) pixels[i] = 1.0f / pixels[i];
                lo=fminf(lo,pixels[i]); hi=fmaxf(hi,pixels[i]);
            }
            if (!isfinite(hi) || !(hi>lo)) return 3;
            uint32_t dims[2]={(uint32_t)w,(uint32_t)h};
            sink(ctx,dims,sizeof(dims));
            // Keep the decoded scanline order. White is nearest the lens.
            NSMutableData *row = [NSMutableData dataWithLength:w];
            uint8_t *output = row.mutableBytes;
            for (size_t y=0; y<h; y++){
                for(size_t x=0;x<w;x++){
                    float p=pixels[y*w+x];
                    output[x]=lroundf(255.0f*fmaxf(0,(p-lo)/(hi-lo)));
                }
                sink(ctx,output,w);
            }
            return 0;
        } @catch (NSException *exception) { return 4; }
    }
}
