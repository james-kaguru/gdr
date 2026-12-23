import type { MsdfFontResources } from "../msdf/msdf-font-resources";
import type { MsdfText } from "../msdf/msdf-text";
import type { MsdfTextShape } from "../msdf/msdf-text-shape";

const TEXT_FLOATS = 24;
const LETTER_FLOATS = 4;

// All the texts of one font, drawn with a single draw call.
export class MsdfTextBatch {
	private textBuffer?: GPUBuffer;
	private letterBuffer?: GPUBuffer;
	private bindGroup?: GPUBindGroup;

	private shapes: MsdfTextShape[] = [];
	private letterCount = 0;
	private uploadedTexts = new Float32Array(0);

	constructor(
		private gpuDevice: GPUDevice,
		private fontResources: MsdfFontResources,
		private bindGroupLayout: GPUBindGroupLayout,
	) {}

	update(texts: MsdfText[]) {
		this.updateTexts(texts);
		this.updateLetters(texts);

		this.bindGroup ??= this.createBindGroup();
	}

	draw(renderPass: GPURenderPassEncoder) {
		renderPass.setBindGroup(1, this.fontResources.bindGroup);
		renderPass.setBindGroup(2, this.bindGroup);
		renderPass.draw(4, this.letterCount);
	}

	private updateTexts(texts: MsdfText[]) {
		const data = new Float32Array(texts.length * TEXT_FLOATS);

		for (const [i, text] of texts.entries()) {
			const offset = i * TEXT_FLOATS;
			data.set(text.updateModelMatrix(), offset);
			data.set(text.color, offset + 16);
			data[offset + 20] = text.fontSize / text.font.lineHeight;
		}

		const { uploadedTexts } = this;
		if (
			data.length === uploadedTexts.length &&
			data.every((value, i) => value === uploadedTexts[i])
		)
			return;

		this.uploadedTexts = data;
		this.textBuffer = this.upload("msdf batch texts", data, this.textBuffer);
	}

	// Rebuilds every letter when any words, or the list of texts, change.
	private updateLetters(texts: MsdfText[]) {
		const { shapes } = this;
		if (
			this.letterBuffer &&
			texts.length === shapes.length &&
			texts.every((text, i) => text.shape === shapes[i])
		)
			return;

		this.shapes = texts.map((text) => text.shape);
		this.letterCount = this.shapes.reduce(
			(count, shape) => count + shape.measurements.printedCharCount,
			0,
		);

		const data = new Float32Array(this.letterCount * LETTER_FLOATS);
		let offset = 0;

		for (const [textIndex, shape] of this.shapes.entries()) {
			const end = offset + shape.measurements.printedCharCount * LETTER_FLOATS;
			data.set(shape.charArray.subarray(0, end - offset), offset);
			for (; offset < end; offset += LETTER_FLOATS)
				data[offset + 3] = textIndex;
		}

		this.letterBuffer = this.upload(
			"msdf batch letters",
			data,
			this.letterBuffer,
		);
	}

	private upload(
		label: string,
		data: Float32Array<ArrayBuffer>,
		buffer?: GPUBuffer,
	) {
		if (!buffer || buffer.size < data.byteLength) {
			// At least doubles, so growing text doesn't make a new buffer every time.
			const size = Math.max(data.byteLength, (buffer?.size ?? 128) * 2);

			buffer?.destroy();
			buffer = this.gpuDevice.createBuffer({
				label,
				size,
				usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
			});
			this.bindGroup = undefined;
		}

		this.gpuDevice.queue.writeBuffer(buffer, 0, data);

		return buffer;
	}

	private createBindGroup() {
		if (!this.textBuffer || !this.letterBuffer)
			throw new Error("MsdfTextBatch needs at least one text");

		return this.gpuDevice.createBindGroup({
			label: "msdf batch bind group",
			layout: this.bindGroupLayout,
			entries: [
				{ binding: 0, resource: { buffer: this.textBuffer } },
				{ binding: 1, resource: { buffer: this.letterBuffer } },
			],
		});
	}
}
