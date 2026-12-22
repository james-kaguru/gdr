import type { WebGPUDevice } from "../webgpu-device";

export interface WebGPUTextureProps {
	label: string;
	format: GPUTextureFormat;
	usage: GPUTextureUsageFlags;
	width: number;
	height?: number;
	depthOrArrayLayers?: number;
	dimension?: GPUTextureDimension;
	mipLevelCount?: number;
	sampleCount?: number;
}

export class WebGPUTexture {
	readonly label: string;
	readonly gpuTexture: GPUTexture;
	protected device: WebGPUDevice;
	private defaultView: GPUTextureView | null = null;

	constructor(device: WebGPUDevice, props: WebGPUTextureProps) {
		this.device = device;
		this.label = props.label;

		this.gpuTexture = device.gpuDevice.createTexture({
			label: props.label,
			format: props.format,
			usage: props.usage,
			size: [props.width, props.height ?? 1, props.depthOrArrayLayers ?? 1],
			dimension: props.dimension,
			mipLevelCount: props.mipLevelCount,
			sampleCount: props.sampleCount,
		});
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

	destroy() {
		this.gpuTexture.destroy();
		this.defaultView = null;
	}
}
