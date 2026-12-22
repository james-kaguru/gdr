import type { WebGPUDevice } from "../../webgpu-device";

export interface WebGPUAttachmentTextureProps {
	label: string;
	format: GPUTextureFormat;
}

// A texture that render passes draw into, next to the one of the canvas.
export class WebGPUAttachmentTexture {
	readonly device: WebGPUDevice;
	readonly label: string;
	readonly format: GPUTextureFormat;
	private gpuTexture: GPUTexture | null = null;
	private gpuView: GPUTextureView | null = null;

	constructor(device: WebGPUDevice, props: WebGPUAttachmentTextureProps) {
		this.device = device;
		this.label = props.label;
		this.format = props.format;
	}

	// Every attachment of a pass must have the same size, so this makes a new
	// texture whenever the size changes.
	getView(width: number, height: number): GPUTextureView {
		if (
			this.gpuView &&
			this.gpuTexture?.width === width &&
			this.gpuTexture.height === height
		)
			return this.gpuView;

		this.gpuTexture?.destroy();

		this.gpuTexture = this.device.gpuDevice.createTexture({
			label: this.label,
			size: [width, height],
			format: this.format,
			sampleCount: this.device.sampleCount,
			usage: GPUTextureUsage.RENDER_ATTACHMENT,
		});
		this.gpuView = this.gpuTexture.createView();

		return this.gpuView;
	}
}
