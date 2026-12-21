import type { WebGPUDevice } from "../webgpu-device";
import type { WebGPUShaderModule } from "../webgpu-shader-module";
import type { WebGPUPipelineLayout } from "./webgpu-pipeline-layout";

// The function to run.
export interface ComputeEntryPoints {
	compute: string;
}

export interface WebGPUComputePipelineProps {
	label: string;
	shaderModule: WebGPUShaderModule;
	entryPoints: ComputeEntryPoints;
	overrides?: Record<string, GPUPipelineConstantValue>;
	layout: WebGPUPipelineLayout;
}

export class WebGPUComputePipeline {
	readonly label: string;
	readonly gpuPipeline: GPUComputePipeline;

	constructor(device: WebGPUDevice, props: WebGPUComputePipelineProps) {
		const { gpuDevice } = device;

		this.label = props.label;

		this.gpuPipeline = gpuDevice.createComputePipeline({
			label: props.label,
			layout: props.layout.gpuPipelineLayout,
			compute: {
				module: props.shaderModule.gpuShaderModule,
				entryPoint: props.entryPoints.compute,
				constants: props.overrides,
			},
		});
	}

	bindTo(pass: GPUComputePassEncoder) {
		pass.setPipeline(this.gpuPipeline);
	}
}
