import {
	type WebGPUBindGroup,
	type WebGPUBindGroupProps,
	WebGPUBindGroups,
} from "../../core/webgpu-bind-group";
import type { WebGPUDevice } from "../../core/webgpu-device";
import type {
	ComputeEntryPoints,
	RenderEntryPoints,
	WebGPUPipelineLayout,
} from "../../core/webgpu-pipeline";
import type {
	ShaderLinkOptions,
	ShaderSource,
	WebGPUShaderModule,
} from "../../core/webgpu-shader-module";

// Render and compute pass shaders add their own entry points.
export interface PassShaderBase {
	source: ShaderSource;
	// Only for sources imported with `?link`.
	linkOptions?: ShaderLinkOptions;
	overrides?: Record<string, GPUPipelineConstantValue>;
}

// Render and compute pass resources add their own shader.
export interface GPUPassResourceBaseProps {
	label: string;
	// Shared with other pass resources. These come first, from @group(0).
	externalBindGroups?: WebGPUBindGroup[];
	// Created for this pass resource. Their @group numbers continue after the
	// external ones.
	bindGroups?: WebGPUBindGroupProps[];
}

// What the subclasses hand over, with the default entry points filled in.
interface GPUPassResourceProps extends GPUPassResourceBaseProps {
	shader: PassShaderBase & {
		entryPoints: RenderEntryPoints | ComputeEntryPoints;
	};
}

// What render and compute pass resources have in common.
export abstract class GPUPassResource {
	label: string;
	device: WebGPUDevice;
	bindGroups: WebGPUBindGroups;
	pipelineLayout: WebGPUPipelineLayout;
	shaderModule: WebGPUShaderModule;

	constructor(device: WebGPUDevice, props: GPUPassResourceProps) {
		this.label = props.label;
		this.device = device;
		this.bindGroups = new WebGPUBindGroups([
			...(props.externalBindGroups ?? []),
			...(props.bindGroups ?? []).map((bindGroupProps) =>
				device.createBindGroup({
					...bindGroupProps,
					label: `${props.label} ${bindGroupProps.label}`,
				}),
			),
		]);

		this.pipelineLayout = device.createPipelineLayout({
			label: props.label,
			bindGroupLayouts: this.bindGroups.layouts,
		});

		this.shaderModule = device.createShaderModule({
			label: props.label,
			source: props.shader.source,
			linkOptions: props.shader.linkOptions,
			compilationHints: Object.values(props.shader.entryPoints).map(
				(entryPoint) => ({
					entryPoint,
					layout: this.pipelineLayout.gpuPipelineLayout,
				}),
			),
		});
	}
}
