// Ported from https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf
import type { MsdfFontResources } from "./msdf-font-resources";
import type { MsdfText } from "./msdf-text";
import type { MsdfTextRenderer } from "./msdf-text-renderer";
import type { MsdfTextShape } from "./msdf-text-shape";

export class MsdfTextResources {
	uniformBuffer: GPUBuffer;

	// Set by updateChars.
	private shape?: MsdfTextShape;
	charBuffer!: GPUBuffer;
	renderBundle!: GPURenderBundle;

	// transform (0-15), color (16-19), scale (20)
	private uniforms = new Float32Array(24);
	private uploadedUniforms = new Float32Array(24);

	constructor(
		private textRenderer: MsdfTextRenderer,
		private fontResources: MsdfFontResources,
	) {
		this.uniformBuffer = textRenderer.gpuDevice.createBuffer({
			label: "msdf text uniform buffer",
			size: this.uniforms.byteLength,
			usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
		});
	}

	// Only uploads what changed since the last call.
	update(text: MsdfText) {
		if (text.shape !== this.shape) this.updateChars(text.shape);
		this.updateUniforms(text);
	}

	private updateChars(shape: MsdfTextShape) {
		this.shape = shape;

		this.charBuffer?.destroy();
		this.charBuffer = this.createCharBuffer(shape.charArray);
		this.renderBundle = this.createRenderBundle(
			shape.measurements.printedCharCount,
		);
	}

	private updateUniforms(text: MsdfText) {
		const { uniforms, uploadedUniforms } = this;

		uniforms.set(text.updateModelMatrix(), 0);
		uniforms.set(text.color, 16);
		uniforms[20] = text.fontSize / text.font.lineHeight;

		if (uniforms.every((value, i) => value === uploadedUniforms[i])) return;

		uploadedUniforms.set(uniforms);
		this.textRenderer.gpuDevice.queue.writeBuffer(
			this.uniformBuffer,
			0,
			uniforms,
		);
	}

	private createCharBuffer(charArray: Float32Array) {
		const charBuffer = this.textRenderer.gpuDevice.createBuffer({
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

	private createRenderBundle(charCount: number) {
		const { textRenderer } = this;

		const bindGroup = this.textRenderer.gpuDevice.createBindGroup({
			label: "msdf text bind group",
			layout: textRenderer.textBindGroupLayout,
			entries: [
				{ binding: 0, resource: { buffer: textRenderer.cameraUniformBuffer } },
				{ binding: 1, resource: { buffer: this.uniformBuffer } },
				{ binding: 2, resource: { buffer: this.charBuffer } },
			],
		});

		const encoder = this.textRenderer.gpuDevice.createRenderBundleEncoder(
			textRenderer.renderBundleDescriptor,
		);
		encoder.setPipeline(textRenderer.pipeline);
		encoder.setBindGroup(0, this.fontResources.bindGroup);
		encoder.setBindGroup(1, bindGroup);
		encoder.draw(4, charCount);

		return encoder.finish();
	}
}
