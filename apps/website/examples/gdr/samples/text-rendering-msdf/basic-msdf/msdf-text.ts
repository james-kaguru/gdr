// Ported from https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf
import { Node3D } from "gdr";
import { mat4 } from "wgpu-matrix";
import type { MsdfFont } from "./msdf-font";
import type { MsdfTextRenderer } from "./msdf-text-renderer";
import { MsdfTextShape } from "./msdf-text-shape";
import type { MsdfTextFormattingOptions, MsdfTextMeasurements } from "./types";

export class MsdfText extends Node3D {
	// transform (0-15), color (16-19), scale (20)
	private uniforms = new Float32Array(24);
	private uniformsDirty = true;

	gpuDevice: GPUDevice;
	font: MsdfFont;
	uniformBuffer: GPUBuffer;

	// Set by setText.
	text!: string;
	measurements!: MsdfTextMeasurements;
	charBuffer!: GPUBuffer;
	private renderBundle!: GPURenderBundle;

	private centered: boolean;

	constructor(
		private textRenderer: MsdfTextRenderer,
		font: MsdfFont,
		text: string,
		options: MsdfTextFormattingOptions = {},
	) {
		super();
		this.gpuDevice = textRenderer.gpuDevice;
		this.font = font;
		this.centered = options.centered ?? false;

		this.uniformBuffer = this.gpuDevice.createBuffer({
			label: "msdf text uniform buffer",
			size: this.uniforms.byteLength,
			usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
		});

		this.setColor(...(options.color ?? [1, 1, 1, 1]));
		this.setFontSize(options.fontSize ?? 1);
		this.setText(text);
	}

	getRenderBundle() {
		this.updateModelMatrix();
		if (!mat4.equals(this.modelMatrix, this.uniforms)) {
			this.uniforms.set(this.modelMatrix, 0);
			this.uniformsDirty = true;
		}

		if (this.uniformsDirty) {
			this.uniformsDirty = false;
			this.gpuDevice.queue.writeBuffer(this.uniformBuffer, 0, this.uniforms);
		}
		return this.renderBundle;
	}

	setText(text: string) {
		if (text === this.text) return;
		this.text = text;

		const shape = new MsdfTextShape(this.font.atlas, text, {
			centered: this.centered,
		});
		this.measurements = shape.measurements;

		this.charBuffer?.destroy();
		this.charBuffer = this.createCharBuffer(shape.charArray);
		this.renderBundle = this.createRenderBundle();
	}

	setColor(r: number, g: number, b: number, a = 1.0) {
		this.uniforms[16] = r;
		this.uniforms[17] = g;
		this.uniforms[18] = b;
		this.uniforms[19] = a;
		this.uniformsDirty = true;
	}

	setFontSize(fontSize: number) {
		this.uniforms[20] = fontSize / this.font.atlas.lineHeight;
		this.uniformsDirty = true;
	}

	private createCharBuffer(charArray: Float32Array) {
		const charBuffer = this.gpuDevice.createBuffer({
			label: "msdf text char buffer",
			// An empty buffer can't be bound, so empty text still gets one slot.
			size: Math.max(charArray.byteLength, 16),
			usage: GPUBufferUsage.STORAGE,
			mappedAtCreation: true,
		});

		new Float32Array(charBuffer.getMappedRange()).set(charArray);
		charBuffer.unmap();

		return charBuffer;
	}

	private createRenderBundle() {
		const { textRenderer } = this;

		const bindGroup = this.gpuDevice.createBindGroup({
			label: "msdf text bind group",
			layout: textRenderer.textBindGroupLayout,
			entries: [
				{ binding: 0, resource: { buffer: textRenderer.cameraUniformBuffer } },
				{ binding: 1, resource: { buffer: this.uniformBuffer } },
				{ binding: 2, resource: { buffer: this.charBuffer } },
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
