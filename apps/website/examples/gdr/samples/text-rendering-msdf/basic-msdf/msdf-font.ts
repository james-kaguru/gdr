// Ported from https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf
import type { MsdfFontAtlas } from "./msdf-font-atlas";

export class MsdfFont {
	atlas: MsdfFontAtlas;
	texture: GPUTexture;
	sampler: GPUSampler;
	charsBuffer: GPUBuffer;
	bindGroup: GPUBindGroup;

	constructor(
		gpuDevice: GPUDevice,
		atlas: MsdfFontAtlas,
		bindGroupLayout: GPUBindGroupLayout,
	) {
		this.atlas = atlas;

		// TODO: Allow multi-page fonts
		this.texture = this.createTexture(gpuDevice, atlas.pages[0]);

		this.sampler = gpuDevice.createSampler({
			label: "MSDF text sampler",
			minFilter: "linear",
			magFilter: "linear",
			mipmapFilter: "linear",
			maxAnisotropy: 16,
		});

		this.charsBuffer = this.createCharsBuffer(gpuDevice, atlas);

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

	private createCharsBuffer(gpuDevice: GPUDevice, atlas: MsdfFontAtlas) {
		const charsBuffer = gpuDevice.createBuffer({
			label: "MSDF character layout buffer",
			size: atlas.charCount * Float32Array.BYTES_PER_ELEMENT * 8,
			usage: GPUBufferUsage.STORAGE,
			mappedAtCreation: true,
		});

		const charsArray = new Float32Array(charsBuffer.getMappedRange());

		const u = 1 / atlas.common.scaleW;
		const v = 1 / atlas.common.scaleH;

		for (const char of Object.values(atlas.chars)) {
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
