import type { WebGPUDevice } from "../../core/webgpu-device";
import type {
	ComputeEntryPoints,
	WebGPUComputePipeline,
} from "../../core/webgpu-pipeline";
import {
	GPUPassResource,
	type GPUPassResourceBaseProps,
	type PassShaderBase,
} from "./gpu-pass-resource";

type Workgroups = [x: number, y?: number, z?: number];

export interface ComputePassShader extends PassShaderBase {
	// Defaults to "computeMain".
	entryPoints?: Partial<ComputeEntryPoints>;
}

export interface ComputePassResourceProps extends GPUPassResourceBaseProps {
	shader: ComputePassShader;
	// How many workgroups to run.
	workgroups: Workgroups;
}

export class ComputePassResource extends GPUPassResource {
	pipeline: WebGPUComputePipeline;
	workgroups: Workgroups;

	constructor(device: WebGPUDevice, props: ComputePassResourceProps) {
		const { compute = "computeMain" } = props.shader.entryPoints ?? {};
		const entryPoints: ComputeEntryPoints = { compute };

		super(device, { ...props, shader: { ...props.shader, entryPoints } });

		this.workgroups = props.workgroups;

		this.pipeline = device.createComputePipeline({
			label: props.label,
			shaderModule: this.shaderModule,
			entryPoints,
			overrides: props.shader.overrides,
			layout: this.pipelineLayout,
		});
	}

	runPass(computePass: GPUComputePassEncoder) {
		this.bindGroups.update();

		this.pipeline.bindTo(computePass);
		this.bindGroups.bindTo(computePass);

		computePass.dispatchWorkgroups(...this.workgroups);
	}
}
