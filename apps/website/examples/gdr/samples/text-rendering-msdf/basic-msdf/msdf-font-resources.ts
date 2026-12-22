// Ported from https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf
import type { MsdfFont } from "./msdf-font";

export class MsdfFontResources {
	font: MsdfFont;
	texture: GPUTexture;
	sampler: GPUSampler;
	charsBuffer: GPUBuffer;
	bindGroup: GPUBindGroup;

	constructor(
		gpuDevice: GPUDevice,
		font: MsdfFont,
		bindGroupLayout: GPUBindGroupLayout,
	) {
		this.font = font;

		// TODO: Allow multi-page fonts
		this.texture = this.createTexture(gpuDevice, font.pages[0]);

		this.sampler = gpuDevice.createSampler({
			label: "MSDF text sampler",
			minFilter: "linear",
			magFilter: "linear",
			mipmapFilter: "linear",
			maxAnisotropy: 16,
		});

		this.charsBuffer = this.createCharsBuffer(gpuDevice, font);

		this.bindGroup = gpuDevice.createBindGroup({
			label: "msdf font bind group",
			layout: bindGroupLayout,
			entries: [
				{ binding: 0, resource: this.texture.createView() },
				{ binding: 1, resource: this.sampler },
				{ binding: 2, resource: { buffer: this.charsBuffer } },
			],
		});
	}

	private createTexture(gpuDevice: GPUDevice, image: ImageBitmap) {
		const texture = gpuDevice.createTexture({
			label: "MSDF font texture",
			size: [image.width, image.height, 1],
			format: "rgba8unorm",
			usage:
				GPUTextureUsage.TEXTURE_BINDING |
				GPUTextureUsage.COPY_DST |
				GPUTextureUsage.RENDER_ATTACHMENT,
		});
		gpuDevice.queue.copyExternalImageToTexture({ source: image }, { texture }, [
			image.width,
			image.height,
		]);

		return texture;
	}

	private createCharsBuffer(gpuDevice: GPUDevice, font: MsdfFont) {
		const charsBuffer = gpuDevice.createBuffer({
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
}
