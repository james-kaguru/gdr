import type { WebGPUDevice } from "../webgpu-device";
import { bytesPerTexel } from "./texture-formats";

export type TextureImage = GPUCopyExternalImageSource;
export type TextureTexels = ArrayBufferView<ArrayBuffer>;
export type TextureData = TextureImage | TextureTexels;

export interface WebGPUTextureProps {
	label: string;
	format: GPUTextureFormat;
	data?: TextureData;
	width?: number;
	height?: number;
	depthOrArrayLayers?: number;
	dimension?: GPUTextureDimension;
	mipLevelCount?: number;
	sampleCount?: number;
	usage?: GPUTextureUsageFlags;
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

export class WebGPUTexture {
	readonly label: string;
	readonly gpuTexture: GPUTexture;
	protected device: WebGPUDevice;
	private defaultView: GPUTextureView | null = null;

	constructor(device: WebGPUDevice, props: WebGPUTextureProps) {
		this.device = device;
		this.label = props.label;

		const size = getSize(props);
		const image = props.data && isImage(props.data);

		this.gpuTexture = device.gpuDevice.createTexture({
			label: props.label,
			format: props.format,
			size,
			dimension: props.dimension,
			mipLevelCount: props.mipLevelCount,
			sampleCount: props.sampleCount,
			usage:
				props.usage ??
				GPUTextureUsage.TEXTURE_BINDING |
					GPUTextureUsage.COPY_DST |
					(image ? GPUTextureUsage.RENDER_ATTACHMENT : 0),
		});

		if (props.data) this.write(props.data);
	}

	get format() {
		return this.gpuTexture.format;
	}

	get width() {
		return this.gpuTexture.width;
	}

	get height() {
		return this.gpuTexture.height;
	}

	get depthOrArrayLayers() {
		return this.gpuTexture.depthOrArrayLayers;
	}

	get mipLevelCount() {
		return this.gpuTexture.mipLevelCount;
	}

	get view(): GPUTextureView {
		this.defaultView ??= this.gpuTexture.createView({
			label: `${this.label} view`,
		});

		return this.defaultView;
	}

	createView(descriptor: GPUTextureViewDescriptor = {}): GPUTextureView {
		return this.gpuTexture.createView({
			label: `${this.label} view`,
			...descriptor,
		});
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

	destroy() {
		this.gpuTexture.destroy();
		this.defaultView = null;
	}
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

function getSize(props: WebGPUTextureProps): [number, number, number] {
	const fromImage =
		props.data && isImage(props.data) ? imageSize(props.data) : undefined;

	const width = props.width ?? fromImage?.width;
	const height = props.height ?? fromImage?.height ?? 1;

	if (width === undefined)
		throw new Error(`"${props.label}": a texture needs a width or an image`);

	return [width, height, props.depthOrArrayLayers ?? 1];
}
