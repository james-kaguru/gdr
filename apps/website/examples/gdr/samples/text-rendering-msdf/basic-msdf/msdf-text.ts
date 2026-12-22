// Ported from https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf
import { mat4, type Mat4 } from "wgpu-matrix";
import type { MsdfFont } from "./msdf-font";
import type { MsdfFontAtlas } from "./msdf-font-atlas";
import type { MsdfTextRenderer } from "./msdf-text-renderer";
import type {
	MsdfChar,
	MsdfTextFormattingOptions,
	MsdfTextMeasurements,
} from "./types";

export class MsdfText {
	private bufferArray = new Float32Array(24);
	private bufferArrayDirty = true;

	gpuDevice: GPUDevice;
	font: MsdfFont;
	measurements: MsdfTextMeasurements;
	textBuffer: GPUBuffer;
	private renderBundle: GPURenderBundle;

	constructor(
		textRenderer: MsdfTextRenderer,
		font: MsdfFont,
		text: string,
		options: MsdfTextFormattingOptions = {},
	) {
		this.gpuDevice = textRenderer.gpuDevice;
		this.font = font;

		const { textBuffer, measurements } = this.createTextBuffer(text, options);
		this.textBuffer = textBuffer;
		this.measurements = measurements;
		this.renderBundle = this.createRenderBundle(textRenderer);

		mat4.identity(this.bufferArray);
		this.setColor(...(options.color ?? [1, 1, 1, 1]));
		this.setPixelScale(options.pixelScale ?? 1 / 512);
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

	private createTextBuffer(text: string, options: MsdfTextFormattingOptions) {
		const { atlas } = this.font;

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
			measurements = this.measureText(atlas, text);

			this.measureText(
				atlas,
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
				atlas,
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

		return { textBuffer, measurements };
	}

	private createRenderBundle(textRenderer: MsdfTextRenderer) {
		const bindGroup = this.gpuDevice.createBindGroup({
			label: "msdf text bind group",
			layout: textRenderer.textBindGroupLayout,
			entries: [
				{ binding: 0, resource: { buffer: textRenderer.cameraUniformBuffer } },
				{ binding: 1, resource: { buffer: this.textBuffer } },
			],
		});

		const encoder = this.gpuDevice.createRenderBundleEncoder(
			textRenderer.renderBundleDescriptor,
		);
		encoder.setPipeline(textRenderer.pipeline);
		encoder.setBindGroup(0, this.font.bindGroup);
		encoder.setBindGroup(1, bindGroup);
		encoder.draw(4, this.measurements.printedCharCount);

		return encoder.finish();
	}

	private measureText(
		atlas: MsdfFontAtlas,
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
					textOffsetY -= atlas.lineHeight;
					break;
				case 13: // CR
					break;
				case 32: // Space
					// For spaces, advance the offset without actually adding a character.
					textOffsetX += atlas.getXAdvance(charCode);
					break;
				default: {
					if (charCallback) {
						charCallback(
							textOffsetX,
							textOffsetY,
							line,
							atlas.getChar(charCode),
						);
					}
					textOffsetX += atlas.getXAdvance(charCode, nextCharCode);
					printedCharCount++;
				}
			}
		}

		lineWidths.push(textOffsetX);
		maxWidth = Math.max(maxWidth, textOffsetX);

		return {
			width: maxWidth,
			height: lineWidths.length * atlas.lineHeight,
			lineWidths,
			printedCharCount,
		};
	}
}
