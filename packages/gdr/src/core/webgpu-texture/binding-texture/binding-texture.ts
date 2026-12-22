import type { WebGPUDevice } from "../../webgpu-device";
import { bytesPerTexel } from "../texture-formats";
import { WebGPUTexture, type WebGPUTextureProps } from "../webgpu-texture";

export type TextureImage = GPUCopyExternalImageSource;
export type TextureTexels = ArrayBufferView<ArrayBuffer>;
export type TextureData = TextureImage | TextureTexels;

export interface BindingTextureProps extends Omit<
	WebGPUTextureProps,
	"width" | "usage" | "sampleCount"
> {
	data?: TextureData;
	// Not needed when `data` is an image.
	width?: number;
	usage?: GPUTextureUsageFlags;
}

export interface TextureBindingOptions {
	sampleType?: GPUTextureSampleType;
	viewDimension?: GPUTextureViewDimension;
}

export interface TextureRegion {
	mipLevel?: number;
	origin?: GPUOrigin3D;
	width?: number;
	height?: number;
	depthOrArrayLayers?: number;
}

export interface CopyImageOptions extends TextureRegion {
	flipY?: boolean;
	premultipliedAlpha?: boolean;
}

export class BindingTexture extends WebGPUTexture {
	constructor(
		device: WebGPUDevice,
		{ data, usage, ...props }: BindingTextureProps,
	) {
		super(device, {
			...props,
			...getSize(props, data),
			usage: usage ?? getUsageFlags(data),
		});

		if (data) this.write(data);
	}

	private get defaultSampleType(): GPUTextureSampleType {
		const { format } = this;

		if (format.startsWith("depth")) return "depth";
		if (format.endsWith("uint") || format === "stencil8") return "uint";
		if (format.endsWith("sint")) return "sint";
		// Filtering these needs the "float32-filterable" feature.
		if (format.endsWith("32float")) return "unfilterable-float";

		return "float";
	}

	// The dimension WebGPU gives a view made without one.
	private get defaultViewDimension(): GPUTextureViewDimension {
		const { dimension } = this.gpuTexture;

		return dimension === "2d" && this.depthOrArrayLayers > 1
			? "2d-array"
			: dimension;
	}

	layoutEntry(
		binding: number,
		visibility: GPUShaderStageFlags,
		{
			sampleType = this.defaultSampleType,
			viewDimension = this.defaultViewDimension,
		}: TextureBindingOptions = {},
	): GPUBindGroupLayoutEntry {
		return { binding, visibility, texture: { sampleType, viewDimension } };
	}

	// Takes the same viewDimension as `layoutEntry`, they have to match.
	bindGroupEntry(
		binding: number,
		viewDimension?: GPUTextureViewDimension,
	): GPUBindGroupEntry {
		return {
			binding,
			resource: viewDimension
				? this.createView({ dimension: viewDimension })
				: this.view,
		};
	}

	write(data: TextureData, region: TextureRegion = {}) {
		if (isImage(data)) this.copyImage(data, region);
		else this.writeTexels(data, region);
	}

	copyImage(image: TextureImage, options: CopyImageOptions = {}) {
		const { width, height } = imageSize(image);

		this.device.gpuDevice.queue.copyExternalImageToTexture(
			{ source: image, flipY: options.flipY },
			{
				texture: this.gpuTexture,
				mipLevel: options.mipLevel,
				origin: options.origin,
				premultipliedAlpha: options.premultipliedAlpha,
			},
			[options.width ?? width, options.height ?? height],
		);
	}

	writeTexels(texels: TextureTexels, region: TextureRegion = {}) {
		const mipLevel = region.mipLevel ?? 0;
		const width = region.width ?? Math.max(1, this.width >> mipLevel);
		const height = region.height ?? Math.max(1, this.height >> mipLevel);
		const depthOrArrayLayers =
			region.depthOrArrayLayers ?? this.depthOrArrayLayers;

		const bytesPerRow = width * bytesPerTexel(this.format);
		const byteLength = bytesPerRow * height * depthOrArrayLayers;

		if (texels.byteLength !== byteLength)
			throw new Error(
				`"${this.label}": expected ${byteLength} bytes for ${width}x${height}x${depthOrArrayLayers} ${this.format} but got ${texels.byteLength}`,
			);

		this.device.gpuDevice.queue.writeTexture(
			{ texture: this.gpuTexture, mipLevel, origin: region.origin },
			texels,
			{ bytesPerRow, rowsPerImage: height },
			[width, height, depthOrArrayLayers],
		);
	}
}

function getUsageFlags(data?: TextureData): GPUTextureUsageFlags {
	const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST;

	// copyExternalImageToTexture needs RENDER_ATTACHMENT too.
	return data && isImage(data)
		? usage | GPUTextureUsage.RENDER_ATTACHMENT
		: usage;
}

function isImage(data: TextureData): data is TextureImage {
	return !ArrayBuffer.isView(data);
}

function imageSize(image: TextureImage): { width: number; height: number } {
	if (typeof VideoFrame !== "undefined" && image instanceof VideoFrame)
		return { width: image.displayWidth, height: image.displayHeight };
	if (image instanceof HTMLVideoElement)
		return { width: image.videoWidth, height: image.videoHeight };
	if (image instanceof HTMLImageElement)
		return { width: image.naturalWidth, height: image.naturalHeight };

	return image as { width: number; height: number };
}

function getSize(
	{ label, width, height }: Omit<BindingTextureProps, "data" | "usage">,
	data?: TextureData,
) {
	const image = data && isImage(data) ? imageSize(data) : undefined;
	const size = {
		width: width ?? image?.width,
		height: height ?? image?.height,
	};

	if (size.width === undefined)
		throw new Error(`"${label}": a texture needs a width or an image`);

	return { width: size.width, height: size.height };
}
