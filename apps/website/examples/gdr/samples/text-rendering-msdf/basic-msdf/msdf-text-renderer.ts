// Ported from https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf
import type { Mat4 } from "wgpu-matrix";

import type { MsdfFont } from "./msdf-font";
import { MsdfText } from "./msdf-text";
import msdfTextCode from "./msdf-text.wesl?static";
import type {
	MsdfChar,
	MsdfFontResources,
	MsdfTextFormattingOptions,
	MsdfTextMeasurements,
} from "./types";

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

	async createFontResources(font: MsdfFont): Promise<MsdfFontResources> {
		// TODO: Allow multi-page fonts
		const texture = this.createFontTexture(font.pages[0]);
		const charsBuffer = this.createCharsBuffer(font);

		const bindGroup = this.gpuDevice.createBindGroup({
			label: "msdf font bind group",
			layout: this.fontBindGroupLayout,
			entries: [
				{
					binding: 0,
					resource: texture.createView(),
				},
				{
					binding: 1,
					resource: this.sampler,
				},
				{
					binding: 2,
					resource: { buffer: charsBuffer },
				},
			],
		});

		return { font, pipeline: await this.pipelinePromise, bindGroup };
	}

	private createFontTexture(image: ImageBitmap) {
		const texture = this.gpuDevice.createTexture({
			label: "MSDF font texture",
			size: [image.width, image.height, 1],
			format: "rgba8unorm",
			usage:
				GPUTextureUsage.TEXTURE_BINDING |
				GPUTextureUsage.COPY_DST |
				GPUTextureUsage.RENDER_ATTACHMENT,
		});
		this.gpuDevice.queue.copyExternalImageToTexture(
			{ source: image },
			{ texture },
			[image.width, image.height],
		);

		return texture;
	}

	private createCharsBuffer(font: MsdfFont) {
		const charsBuffer = this.gpuDevice.createBuffer({
			label: "MSDF character layout buffer",
			size: font.charCount * Float32Array.BYTES_PER_ELEMENT * 8,
			usage: GPUBufferUsage.STORAGE,
			mappedAtCreation: true,
		});

		const charsArray = new Float32Array(charsBuffer.getMappedRange());

		const u = 1 / font.common.scaleW;
		const v = 1 / font.common.scaleH;

		for (const char of Object.values(font.chars)) {
			const offset = char.charIndex * 8;
			charsArray[offset] = char.x * u; // texOffset.x
			charsArray[offset + 1] = char.y * v; // texOffset.y
			charsArray[offset + 2] = char.width * u; // texExtent.x
			charsArray[offset + 3] = char.height * v; // texExtent.y
			charsArray[offset + 4] = char.width; // size.x
			charsArray[offset + 5] = char.height; // size.y
			charsArray[offset + 6] = char.xoffset; // offset.x
			charsArray[offset + 7] = -char.yoffset; // offset.y
		}

		charsBuffer.unmap();

		return charsBuffer;
	}

	formatText(
		fontResources: MsdfFontResources,
		text: string,
		options: MsdfTextFormattingOptions = {},
	): MsdfText {
		const { font, pipeline, bindGroup: fontBindGroup } = fontResources;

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
		encoder.setPipeline(pipeline);
		encoder.setBindGroup(0, fontBindGroup);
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
