// Ported from https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf
import type { Mat4 } from "wgpu-matrix";

import type { MsdfFont } from "./msdf-font";
import { MsdfFontResources } from "./msdf-font-resources";
import { MsdfText } from "./msdf-text";
import { MsdfTextResources } from "./msdf-text-resources";
import msdfTextCode from "./msdf-text.wesl?static";
import type { MsdfTextFormattingOptions } from "./types";

export class MsdfTextRenderer {
	fontBindGroupLayout: GPUBindGroupLayout;
	textBindGroupLayout: GPUBindGroupLayout;
	pipeline: GPURenderPipeline;
	cameraUniformBuffer: GPUBuffer;

	renderBundleDescriptor: GPURenderBundleEncoderDescriptor;
	cameraArray: Float32Array = new Float32Array(16 * 2);

	// Weak, so fonts and texts that are no longer used take their resources with them.
	private fontResources = new WeakMap<MsdfFont, MsdfFontResources>();
	private textResources = new WeakMap<MsdfText, MsdfTextResources>();

	constructor(
		public gpuDevice: GPUDevice,
		colorFormat: GPUTextureFormat,
	) {
		this.renderBundleDescriptor = {
			colorFormats: [colorFormat],
		};

		this.cameraUniformBuffer = gpuDevice.createBuffer({
			label: "MSDF camera uniform buffer",
			size: this.cameraArray.byteLength,
			usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.UNIFORM,
		});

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

		this.textBindGroupLayout = gpuDevice.createBindGroupLayout({
			label: "MSDF text group layout",
			entries: [
				{
					binding: 0,
					visibility: GPUShaderStage.VERTEX,
					buffer: {},
				},
				{
					binding: 1,
					visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
					buffer: {},
				},
				{
					binding: 2,
					visibility: GPUShaderStage.VERTEX,
					buffer: { type: "read-only-storage" },
				},
			],
		});

		const shaderModule = gpuDevice.createShaderModule({
			label: "MSDF text shader",
			code: msdfTextCode,
		});

		this.pipeline = gpuDevice.createRenderPipeline({
			label: `msdf text pipeline`,
			layout: gpuDevice.createPipelineLayout({
				bindGroupLayouts: [this.fontBindGroupLayout, this.textBindGroupLayout],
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

	createText(
		font: MsdfFont,
		text: string,
		options?: MsdfTextFormattingOptions,
	): MsdfText {
		return new MsdfText(font, text, options);
	}

	updateCamera(projection: Mat4, view: Mat4) {
		this.cameraArray.set(projection, 0);
		this.cameraArray.set(view, 16);
		this.gpuDevice.queue.writeBuffer(
			this.cameraUniformBuffer,
			0,
			this.cameraArray,
		);
	}

	render(renderPass: GPURenderPassEncoder, ...texts: MsdfText[]) {
		const renderBundles = texts.map((text) => {
			const resources = this.getTextResources(text);
			resources.update(text);
			return resources.renderBundle;
		});
		renderPass.executeBundles(renderBundles);
	}

	private getFontResources(font: MsdfFont) {
		let resources = this.fontResources.get(font);
		if (!resources) {
			resources = new MsdfFontResources(
				this.gpuDevice,
				font,
				this.fontBindGroupLayout,
			);
			this.fontResources.set(font, resources);
		}
		return resources;
	}

	private getTextResources(text: MsdfText) {
		let resources = this.textResources.get(text);
		if (!resources) {
			resources = new MsdfTextResources(this, this.getFontResources(text.font));
			this.textResources.set(text, resources);
		}
		return resources;
	}
}
