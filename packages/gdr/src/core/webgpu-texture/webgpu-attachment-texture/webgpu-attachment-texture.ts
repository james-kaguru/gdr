import type { WebGPUDevice } from "../../webgpu-device";
import { WebGPUTexture } from "../webgpu-texture";

export interface WebGPUAttachmentTextureProps {
	label: string;
	format: GPUTextureFormat;
}

// A texture that render passes draw into, next to the one of the canvas.
export class WebGPUAttachmentTexture {
	readonly device: WebGPUDevice;
	readonly label: string;
	readonly format: GPUTextureFormat;
	private texture: WebGPUTexture | null = null;

	constructor(device: WebGPUDevice, props: WebGPUAttachmentTextureProps) {
		this.device = device;
		this.label = props.label;
		this.format = props.format;
	}

	// Every attachment of a pass must have the same size, so this makes a new
	// texture whenever the size changes.
	getView(width: number, height: number): GPUTextureView {
		if (this.texture?.width === width && this.texture.height === height)
			return this.texture.view;

		this.texture?.destroy();

		this.texture = new WebGPUTexture(this.device, {
			label: this.label,
			format: this.format,
			width,
			height,
			sampleCount: this.device.sampleCount,
			usage: GPUTextureUsage.RENDER_ATTACHMENT,
		});

		return this.texture.view;
	}
}
