import type { IndexArray } from "../../core/host-array";
import type { IndexBuffer, VertexBuffers } from "../../core/webgpu-buffer";
import type { WebGPUDevice } from "../../core/webgpu-device";
import type {
	RenderEntryPoints,
	WebGPURenderPipeline,
} from "../../core/webgpu-pipeline";
import type { Geometry, VertexArrays } from "../geometries";
import {
	GPUPassResource,
	type GPUPassResourceBaseProps,
	type PassShaderBase,
} from "./gpu-pass-resource";

export interface RenderPassShader extends PassShaderBase {
	entryPoints?: Partial<RenderEntryPoints>;
}

interface RenderPassResourceBaseProps extends GPUPassResourceBaseProps {
	shader: RenderPassShader;
	cullMode?: GPUCullMode;
	depthStencil?: Partial<GPUDepthStencilState>;
	blend?: GPUBlendState;
}

export type RenderPassResourceProps =
	| (RenderPassResourceBaseProps & {
			vertexArrays: VertexArrays;
			vertexCount: number;
			instanceCount?: number;
			indexArray?: IndexArray | null;
			geometry?: never;
	  })
	| (RenderPassResourceBaseProps & {
			vertexArrays?: never;
			vertexCount?: never;
			instanceCount?: never;
			indexArray?: never;
			geometry: Geometry;
	  });

interface RenderPassBuffers {
	indexBuffer: IndexBuffer | null;
	vertexBuffers: VertexBuffers;
}

export class RenderPassResource extends GPUPassResource {
	pipeline: WebGPURenderPipeline;
	vertexBuffers: VertexBuffers;
	indexBuffer: IndexBuffer | null;

	constructor(device: WebGPUDevice, props: RenderPassResourceProps) {
		const { vertex = "vertexMain", fragment = "fragmentMain" } =
			props.shader.entryPoints ?? {};
		const entryPoints: RenderEntryPoints = { vertex, fragment };

		super(device, { ...props, shader: { ...props.shader, entryPoints } });

		const buffers = this.getBuffers(props);

		this.indexBuffer = buffers.indexBuffer;
		this.vertexBuffers = buffers.vertexBuffers;

		this.pipeline = device.createRenderPipeline({
			label: props.label,
			shaderModule: this.shaderModule,
			entryPoints,
			overrides: props.shader.overrides,
			vertexLayouts: this.vertexBuffers.layouts,
			layout: this.pipelineLayout,
			topology: props.geometry?.topology,
			cullMode: props.cullMode,
			depthStencil: props.depthStencil,
			blend: props.blend,
		});
	}

	setGeometry(geometry: Geometry) {
		const { label } = this;
		const vertexBuffers = this.device.createVertexBuffers({
			label,
			data: geometry.vertexArrays,
			vertexCount: geometry.vertexCount,
			instanceCount: geometry.instanceCount,
		});

		if (
			JSON.stringify(vertexBuffers.layouts) !==
			JSON.stringify(this.vertexBuffers.layouts)
		)
			throw new Error(
				`${label}: the new geometry has a different vertex layout`,
			);

		for (const { gpuBuffer } of this.vertexBuffers.buffers) gpuBuffer.destroy();
		this.indexBuffer?.gpuBuffer.destroy();

		this.vertexBuffers = vertexBuffers;
		this.indexBuffer = geometry.indexArray
			? this.device.createIndexBuffer({
					data: geometry.indexArray,
					label: `${label} index buffer`,
				})
			: null;
	}

	private getBuffers(props: RenderPassResourceProps): RenderPassBuffers {
		if (props.geometry) {
			const vertexBuffers = this.device.createVertexBuffers({
				label: props.label,
				data: props.geometry.vertexArrays,
				vertexCount: props.geometry.vertexCount,
				instanceCount: props.geometry.instanceCount,
			});

			return {
				indexBuffer: props.geometry.indexArray
					? this.device.createIndexBuffer({
							data: props.geometry.indexArray,
							label: `${props.label} index buffer`,
						})
					: null,
				vertexBuffers,
			};
		}

		const vertexBuffers = this.device.createVertexBuffers({
			label: props.label,
			data: props.vertexArrays,
			vertexCount: props.vertexCount,
			instanceCount: props.instanceCount,
		});

		return {
			indexBuffer: props.indexArray
				? this.device.createIndexBuffer({
						data: props.indexArray,
						label: `${props.label} index buffer`,
					})
				: null,
			vertexBuffers,
		};
	}

	runPass(renderPass: GPURenderPassEncoder) {
		this.bindGroups.update();

		this.pipeline.bindTo(renderPass);
		this.bindGroups.bindTo(renderPass);
		this.vertexBuffers.bindTo(renderPass);
		this.indexBuffer?.bindTo(renderPass);

		if (this.indexBuffer)
			renderPass.drawIndexed(
				this.indexBuffer.indexCount,
				this.vertexBuffers.instanceCount,
			);
		if (!this.indexBuffer)
			renderPass.draw(
				this.vertexBuffers.vertexCount,
				this.vertexBuffers.instanceCount,
			);
	}
}
