// Ported from https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf
import { mat4, type Mat4 } from "wgpu-matrix";

import { createMsdfFont, type MsdfChar, type MsdfFont } from "./msdf-font";
import msdfTextCode from "./msdf-text.wesl?static";

export interface MsdfTextMeasurements {
	width: number;
	height: number;
	lineWidths: number[];
	printedCharCount: number;
}

export class MsdfText {
	private bufferArray = new Float32Array(24);
	private bufferArrayDirty = true;

	constructor(
		public gpuDevice: GPUDevice,
		private renderBundle: GPURenderBundle,
		public measurements: MsdfTextMeasurements,
		public font: MsdfFont,
		public textBuffer: GPUBuffer,
	) {
		mat4.identity(this.bufferArray);
		this.setColor(1, 1, 1, 1);
		this.setPixelScale(1 / 512);
		this.bufferArrayDirty = true;
	}

	getRenderBundle() {
		if (this.bufferArrayDirty) {
			this.bufferArrayDirty = false;
			this.gpuDevice.queue.writeBuffer(
				this.textBuffer,
				0,
				this.bufferArray,
				0,
				this.bufferArray.length,
			);
		}
		return this.renderBundle;
	}

	setTransform(matrix: Mat4) {
		mat4.copy(matrix, this.bufferArray);
		this.bufferArrayDirty = true;
	}

	setColor(r: number, g: number, b: number, a = 1.0) {
		this.bufferArray[16] = r;
		this.bufferArray[17] = g;
		this.bufferArray[18] = b;
		this.bufferArray[19] = a;
		this.bufferArrayDirty = true;
	}

	setPixelScale(pixelScale: number) {
		this.bufferArray[20] = pixelScale;
		this.bufferArrayDirty = true;
	}
}

export interface MsdfTextFormattingOptions {
	centered?: boolean;
	pixelScale?: number;
	color?: [number, number, number, number];
}

export class MsdfTextRenderer {
	fontBindGroupLayout: GPUBindGroupLayout;
	textBindGroupLayout: GPUBindGroupLayout;
	pipelinePromise: Promise<GPURenderPipeline>;
	sampler: GPUSampler;
	cameraUniformBuffer: GPUBuffer;

	renderBundleDescriptor: GPURenderBundleEncoderDescriptor;
	cameraArray: Float32Array = new Float32Array(16 * 2);

	constructor(
		public gpuDevice: GPUDevice,
		colorFormat: GPUTextureFormat,
	) {
		this.renderBundleDescriptor = {
			colorFormats: [colorFormat],
		};

		this.sampler = gpuDevice.createSampler({
			label: "MSDF text sampler",
			minFilter: "linear",
			magFilter: "linear",
			mipmapFilter: "linear",
			maxAnisotropy: 16,
		});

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
					buffer: { type: "read-only-storage" },
				},
			],
		});

		const shaderModule = gpuDevice.createShaderModule({
			label: "MSDF text shader",
			code: msdfTextCode,
		});

		this.pipelinePromise = gpuDevice.createRenderPipelineAsync({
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

	createFont(fontJsonUrl: string): Promise<MsdfFont> {
		return createMsdfFont(this.gpuDevice, fontJsonUrl, {
			bindGroupLayout: this.fontBindGroupLayout,
			sampler: this.sampler,
			pipeline: this.pipelinePromise,
		});
	}

	formatText(
		font: MsdfFont,
		text: string,
		options: MsdfTextFormattingOptions = {},
	): MsdfText {
		const textBuffer = this.gpuDevice.createBuffer({
			label: "msdf text buffer",
			size: (text.length + 6) * Float32Array.BYTES_PER_ELEMENT * 4,
			usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
			mappedAtCreation: true,
		});

		const textArray = new Float32Array(textBuffer.getMappedRange());
		let offset = 24; // Accounts for the values managed by MsdfText internally.

		let measurements: MsdfTextMeasurements;
		if (options.centered) {
			measurements = this.measureText(font, text);

			this.measureText(
				font,
				text,
				(textX: number, textY: number, line: number, char: MsdfChar) => {
					const lineOffset =
						measurements.width * -0.5 -
						(measurements.width - measurements.lineWidths[line]) * -0.5;

					textArray[offset] = textX + lineOffset;
					textArray[offset + 1] = textY + measurements.height * 0.5;
					textArray[offset + 2] = char.charIndex;
					offset += 4;
				},
			);
		} else {
			measurements = this.measureText(
				font,
				text,
				(textX: number, textY: number, line: number, char: MsdfChar) => {
					textArray[offset] = textX;
					textArray[offset + 1] = textY;
					textArray[offset + 2] = char.charIndex;
					offset += 4;
				},
			);
		}

		textBuffer.unmap();

		const bindGroup = this.gpuDevice.createBindGroup({
			label: "msdf text bind group",
			layout: this.textBindGroupLayout,
			entries: [
				{ binding: 0, resource: { buffer: this.cameraUniformBuffer } },
				{ binding: 1, resource: { buffer: textBuffer } },
			],
		});

		const encoder = this.gpuDevice.createRenderBundleEncoder(
			this.renderBundleDescriptor,
		);
		encoder.setPipeline(font.pipeline);
		encoder.setBindGroup(0, font.bindGroup);
		encoder.setBindGroup(1, bindGroup);
		encoder.draw(4, measurements.printedCharCount);
		const renderBundle = encoder.finish();

		const msdfText = new MsdfText(
			this.gpuDevice,
			renderBundle,
			measurements,
			font,
			textBuffer,
		);
		if (options.pixelScale !== undefined) {
			msdfText.setPixelScale(options.pixelScale);
		}

		if (options.color !== undefined) {
			msdfText.setColor(...options.color);
		}

		return msdfText;
	}

	measureText(
		font: MsdfFont,
		text: string,
		charCallback?: (x: number, y: number, line: number, char: MsdfChar) => void,
	): MsdfTextMeasurements {
		let maxWidth = 0;
		const lineWidths: number[] = [];

		let textOffsetX = 0;
		let textOffsetY = 0;
		let line = 0;
		let printedCharCount = 0;
		let nextCharCode = text.charCodeAt(0);
		for (let i = 0; i < text.length; ++i) {
			const charCode = nextCharCode;
			nextCharCode = i < text.length - 1 ? text.charCodeAt(i + 1) : -1;

			switch (charCode) {
				case 10: // Newline
					lineWidths.push(textOffsetX);
					line++;
					maxWidth = Math.max(maxWidth, textOffsetX);
					textOffsetX = 0;
					textOffsetY -= font.lineHeight;
					break;
				case 13: // CR
					break;
				case 32: // Space
					// For spaces, advance the offset without actually adding a character.
					textOffsetX += font.getXAdvance(charCode);
					break;
				default: {
					if (charCallback) {
						charCallback(
							textOffsetX,
							textOffsetY,
							line,
							font.getChar(charCode),
						);
					}
					textOffsetX += font.getXAdvance(charCode, nextCharCode);
					printedCharCount++;
				}
			}
		}

		lineWidths.push(textOffsetX);
		maxWidth = Math.max(maxWidth, textOffsetX);

		return {
			width: maxWidth,
			height: lineWidths.length * font.lineHeight,
			lineWidths,
			printedCharCount,
		};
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

	render(renderPass: GPURenderPassEncoder, ...text: MsdfText[]) {
		const renderBundles = text.map((t) => t.getRenderBundle());
		renderPass.executeBundles(renderBundles);
	}
}
