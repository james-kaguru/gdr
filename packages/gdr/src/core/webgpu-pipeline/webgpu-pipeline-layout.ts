import type { WebGPUDevice } from "../webgpu-device";

export interface WebGPUPipelineLayoutProps {
	label: string;
	// The position in the array is the @group number in the shader.
	bindGroupLayouts: GPUBindGroupLayout[];
	// Bytes of var<immediate> data, a multiple of 4. Only the size is part of the
	// layout, the values are set on the pass with setImmediates.
	immediateSize?: number;
}

// Separate from the pipeline so it can exist before the shader module, whose
// compilation hints need it. Pipelines with the same layout can also share it.
export class WebGPUPipelineLayout {
	readonly label: string;
	readonly gpuPipelineLayout: GPUPipelineLayout;

	constructor(device: WebGPUDevice, props: WebGPUPipelineLayoutProps) {
		this.label = props.label;

		this.gpuPipelineLayout = device.gpuDevice.createPipelineLayout({
			label: `${props.label} pipeline layout`,
			bindGroupLayouts: props.bindGroupLayouts,
			immediateSize: props.immediateSize,
		});
	}
}
