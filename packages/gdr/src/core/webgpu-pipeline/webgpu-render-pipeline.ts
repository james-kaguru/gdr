import type { WebGPUDevice } from "../webgpu-device";
import type { WebGPUShaderModule } from "../webgpu-shader-module";
import type { WebGPUPipelineLayout } from "./webgpu-pipeline-layout";

// The function to run for each stage.
export interface RenderEntryPoints {
	vertex: string;
	fragment: string;
}

// Takes only layouts, never buffers or bind groups, so one pipeline can draw
// several meshes.
export interface WebGPURenderPipelineProps {
	label: string;
	shaderModule: WebGPUShaderModule;
	entryPoints: RenderEntryPoints;
	overrides?: Record<string, GPUPipelineConstantValue>;
	vertexLayouts: GPUVertexBufferLayout[];
	layout: WebGPUPipelineLayout;
	topology?: GPUPrimitiveTopology;
	// Defaults to "none".
	cullMode?: GPUCullMode;
	// Defaults to the format of the canvas view.
	format?: GPUTextureFormat;
	// Changes parts of the default depth test.
	depthStencil?: Partial<GPUDepthStencilState>;
	blend?: GPUBlendState;
}

export class WebGPURenderPipeline {
	readonly label: string;
	readonly gpuPipeline: GPURenderPipeline;

	constructor(device: WebGPUDevice, props: WebGPURenderPipelineProps) {
		const { gpuDevice } = device;

		this.label = props.label;

		const module = props.shaderModule.gpuShaderModule;

		this.gpuPipeline = gpuDevice.createRenderPipeline({
			label: props.label,
			layout: props.layout.gpuPipelineLayout,
			vertex: {
				module,
				entryPoint: props.entryPoints.vertex,
				constants: props.overrides,
				buffers: props.vertexLayouts,
			},
			fragment: {
				module,
				entryPoint: props.entryPoints.fragment,
				constants: props.overrides,
				targets: [
					{ format: props.format ?? device.viewFormat, blend: props.blend },
				],
			},
			primitive: {
				cullMode: props.cullMode ?? "none",
				topology: props.topology ?? "triangle-list",
			},
			depthStencil: {
				format: device.depthFormat,
				depthWriteEnabled: true,
				// Of two things at the same depth, the last one drawn wins.
				depthCompare: "less-equal",
				...props.depthStencil,
			},
			multisample: { count: device.sampleCount },
		});
	}

	bindTo(pass: GPURenderCommandsMixin) {
		pass.setPipeline(this.gpuPipeline);
	}
}
