import type { WebGPUBindGroup } from "gdr";

import type { MsdfFont } from "../msdf/msdf-font";
import { MsdfFontResources } from "../msdf/msdf-font-resources";
import type { MsdfText } from "../msdf/msdf-text";
import batchedMsdfTextCode from "./batched-msdf-text.wesl?static";
import { MsdfTextBatch } from "./msdf-text-batch";

// Experimental: draws all the texts of a font with one draw call.
export class BatchedMsdfTextRenderer {
	fontBindGroupLayout: GPUBindGroupLayout;
	batchBindGroupLayout: GPUBindGroupLayout;
	pipeline: GPURenderPipeline;

	// Weak, so a font that is no longer used takes its batch with it.
	private batches = new WeakMap<MsdfFont, MsdfTextBatch>();

	constructor(
		public gpuDevice: GPUDevice,
		colorFormat: GPUTextureFormat,
		public cameraBindGroup: WebGPUBindGroup,
	) {
		this.fontBindGroupLayout = gpuDevice.createBindGroupLayout({
			label: "MSDF font group layout",
			entries: [
				{
					binding: 0,
					visibility: GPUShaderStage.FRAGMENT,
					texture: {},
				},
				{
					binding: 1,
					visibility: GPUShaderStage.FRAGMENT,
					sampler: {},
				},
				{
					binding: 2,
					visibility: GPUShaderStage.VERTEX,
					buffer: { type: "read-only-storage" },
				},
			],
		});

		this.batchBindGroupLayout = gpuDevice.createBindGroupLayout({
			label: "MSDF batch group layout",
			entries: [
				{
					binding: 0,
					visibility: GPUShaderStage.VERTEX,
					buffer: { type: "read-only-storage" },
				},
				{
					binding: 1,
					visibility: GPUShaderStage.VERTEX,
					buffer: { type: "read-only-storage" },
				},
			],
		});

		const shaderModule = gpuDevice.createShaderModule({
			label: "batched MSDF text shader",
			code: batchedMsdfTextCode,
		});

		this.pipeline = gpuDevice.createRenderPipeline({
			label: `batched msdf text pipeline`,
			layout: gpuDevice.createPipelineLayout({
				bindGroupLayouts: [
					cameraBindGroup.layout,
					this.fontBindGroupLayout,
					this.batchBindGroupLayout,
				],
			}),
			vertex: {
				module: shaderModule,
				entryPoint: "vertexMain",
			},
			fragment: {
				module: shaderModule,
				entryPoint: "fragmentMain",
				targets: [
					{
						format: colorFormat,
						blend: {
							color: {
								srcFactor: "src-alpha",
								dstFactor: "one-minus-src-alpha",
							},
							alpha: {
								srcFactor: "one",
								dstFactor: "one",
							},
						},
					},
				],
			},
			primitive: {
				topology: "triangle-strip",
				stripIndexFormat: "uint32",
			},
		});
	}

	// Call this once per frame: a second call would overwrite the first one's texts.
	render(renderPass: GPURenderPassEncoder, ...texts: MsdfText[]) {
		renderPass.setPipeline(this.pipeline);
		renderPass.setBindGroup(0, this.cameraBindGroup.gpuBindGroup);

		for (const [font, fontTexts] of this.groupByFont(texts)) {
			const batch = this.getBatch(font);
			batch.update(fontTexts);
			batch.draw(renderPass);
		}
	}

	private groupByFont(texts: MsdfText[]) {
		const groups = new Map<MsdfFont, MsdfText[]>();
		for (const text of texts) {
			const group = groups.get(text.font);
			if (group) group.push(text);
			else groups.set(text.font, [text]);
		}
		return groups;
	}

	private getBatch(font: MsdfFont) {
		let batch = this.batches.get(font);
		if (!batch) {
			batch = new MsdfTextBatch(
				this.gpuDevice,
				new MsdfFontResources(this.gpuDevice, font, this.fontBindGroupLayout),
				this.batchBindGroupLayout,
			);
			this.batches.set(font, batch);
		}
		return batch;
	}
}
