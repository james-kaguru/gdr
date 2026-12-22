// Ported from https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf
import { mat4, type Mat4 } from "wgpu-matrix";
import type { MsdfFont } from "./msdf-font";
import type { MsdfTextRenderer } from "./msdf-text-renderer";
import { MsdfTextShape } from "./msdf-text-shape";
import type { MsdfTextFormattingOptions, MsdfTextMeasurements } from "./types";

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

		const shape = new MsdfTextShape(font.atlas, text, options);
		this.measurements = shape.measurements;
		this.textBuffer = this.createTextBuffer(shape.charArray);
		this.renderBundle = this.createRenderBundle(textRenderer);

		mat4.identity(this.bufferArray);
		this.setColor(...(options.color ?? [1, 1, 1, 1]));
		this.setFontSize(options.fontSize ?? 1);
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

	setFontSize(fontSize: number) {
		this.bufferArray[20] = fontSize / this.font.atlas.lineHeight;
		this.bufferArrayDirty = true;
	}

	private createTextBuffer(charArray: Float32Array) {
		const textBuffer = this.gpuDevice.createBuffer({
			label: "msdf text buffer",
			size: this.bufferArray.byteLength + charArray.byteLength,
			usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
			mappedAtCreation: true,
		});

		// The start is written by getRenderBundle.
		new Float32Array(textBuffer.getMappedRange()).set(
			charArray,
			this.bufferArray.length,
		);
		textBuffer.unmap();

		return textBuffer;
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
}
