import type { WebGPUDevice } from "../webgpu-device";

export interface WebGPUSamplerProps extends Omit<
	GPUSamplerDescriptor,
	"label"
> {
	label: string;
	// Sets magFilter, minFilter and mipmapFilter.
	filter?: GPUFilterMode;
	// Sets addressModeU, addressModeV and addressModeW.
	addressMode?: GPUAddressMode;
}

export class WebGPUSampler {
	readonly label: string;
	readonly gpuSampler: GPUSampler;
	readonly type: GPUSamplerBindingType;

	constructor(
		device: WebGPUDevice,
		{
			filter = "nearest",
			addressMode = "clamp-to-edge",
			magFilter = filter,
			minFilter = filter,
			mipmapFilter = filter,
			addressModeU = addressMode,
			addressModeV = addressMode,
			addressModeW = addressMode,
			...props
		}: WebGPUSamplerProps,
	) {
		this.label = props.label;

		this.gpuSampler = device.gpuDevice.createSampler({
			...props,
			magFilter,
			minFilter,
			mipmapFilter,
			addressModeU,
			addressModeV,
			addressModeW,
		});

		if (props.compare) this.type = "comparison";
		else if ([magFilter, minFilter, mipmapFilter].includes("linear"))
			this.type = "filtering";
		else this.type = "non-filtering";
	}

	layoutEntry(
		binding: number,
		visibility: GPUShaderStageFlags,
		type: GPUSamplerBindingType = this.type,
	): GPUBindGroupLayoutEntry {
		return { binding, visibility, sampler: { type } };
	}

	bindGroupEntry(binding: number): GPUBindGroupEntry {
		return { binding, resource: this.gpuSampler };
	}
}
