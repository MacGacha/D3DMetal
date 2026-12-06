#pragma once

#import <MetalFX/MetalFX.h>

// GitHub's macOS 26 image has an older SDK. These declarations let it compile
// calls already guarded by @available(macOS 27.0, *) in the implementation.
#if __MAC_OS_X_VERSION_MAX_ALLOWED < 270000
@interface MTLFXTemporalScalerDescriptor (MacGachaSDK27)
@property (nonatomic) BOOL outputResolutionMotionVectorsEnabled;
@property (nonatomic) BOOL jitteredMotionVectorsEnabled;
@end

@interface MTLFXFrameInterpolatorDescriptor (MacGachaSDK27)
@property (nonatomic) BOOL distortionTextureEnabled;
@property (nonatomic) BOOL requiresPrevColorTexture;
@end

@protocol MacGachaMetalFX27 <NSObject>
@property (nonatomic, retain) id<MTLTexture> distortionTexture;
@property (nonatomic) NSUInteger distortionOffsetX;
@property (nonatomic) NSUInteger distortionOffsetY;
@property (nonatomic) NSUInteger distortionWidth;
@property (nonatomic) NSUInteger distortionHeight;
@property (nonatomic) NSUInteger contentWidth;
@property (nonatomic) NSUInteger contentHeight;
@property (nonatomic) NSUInteger depthContentOffsetX;
@property (nonatomic) NSUInteger depthContentOffsetY;
@property (nonatomic) NSUInteger motionContentOffsetX;
@property (nonatomic) NSUInteger motionContentOffsetY;
@property (nonatomic) NSUInteger outputOffsetX;
@property (nonatomic) NSUInteger outputOffsetY;
@property (nonatomic) simd_float4x4 worldToViewMatrix;
@property (nonatomic) simd_float4x4 viewToClipMatrix;
- (MTLTextureUsage)reactiveMaskTextureUsage;
- (void)setColorContentOffsetX:(NSUInteger)value;
- (void)setColorContentOffsetY:(NSUInteger)value;
- (void)setDepthContentOffsetX:(NSUInteger)value;
- (void)setDepthContentOffsetY:(NSUInteger)value;
- (void)setMotionContentOffsetX:(NSUInteger)value;
- (void)setMotionContentOffsetY:(NSUInteger)value;
- (void)setReactiveMaskContentOffsetX:(NSUInteger)value;
- (void)setReactiveMaskContentOffsetY:(NSUInteger)value;
- (void)setOutputOffsetX:(NSUInteger)value;
- (void)setOutputOffsetY:(NSUInteger)value;
@end

#define MACGACHA_METALFX27(value) ((id<MacGachaMetalFX27>)(value))
#else
#define MACGACHA_METALFX27(value) (value)
#endif
