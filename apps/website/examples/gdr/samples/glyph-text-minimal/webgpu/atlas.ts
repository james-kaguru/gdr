/** Turns glyph's portable MSDF atlas into WebGPU resources. One atlas exists per loaded font. */
import type { PortableResource } from "@pmndrs/glyph";
import { msdfBakedPages } from "@pmndrs/glyph/core";
import { createBufferWithData } from "./gpu.ts";

export interface Atlas {
	/** Bound as group 1 of the glyph pipeline. */
	readonly bindGroup: GPUBindGroup;
	dispose(): void;
}

export function createAtlasLayout(device: GPUDevice): GPUBindGroupLayout {
	return device.createBindGroupLayout({
		label: "glyph atlas",
		entries: [
			{
				binding: 0,
				visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
				buffer: { type: "uniform" },
			},
			{
				binding: 1,
				visibility: GPUShaderStage.VERTEX,
				buffer: { type: "read-only-storage" },
			},
			{
				binding: 2,
				visibility: GPUShaderStage.FRAGMENT,
				texture: { viewDimension: "2d-array" },
			},
			{ binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
		],
	});
}

/** Creates a buffer holding `data`, which later `queue.writeBuffer` calls may update. */
export function createBufferWithData(
	device: GPUDevice,
	data: Uint8Array<ArrayBuffer> | Float32Array<ArrayBuffer>,
	usage: GPUBufferUsageFlags,
): GPUBuffer {
	const buffer = device.createBuffer({
		size: Math.max(16, data.byteLength),
		usage: usage | GPUBufferUsage.COPY_DST,
	});
	device.queue.writeBuffer(buffer, 0, data);
	return buffer;
}

export function createAtlas(
	device: GPUDevice,
	layout: GPUBindGroupLayout,
	payload: PortableResource,
): Atlas {
	if (payload.kind !== "group")
		throw new TypeError("Expected the MSDF atlas to be a resource group");
	const bytesOf = (name: string): Uint8Array<ArrayBuffer> => {
		const member = payload.members[name];
		if (member?.kind !== "buffer")
			throw new TypeError(`MSDF atlas is missing its "${name}" buffer`);
		return new Uint8Array(member.bytes);
	};

	// The payload only holds a token for the baked pages; msdfBakedPages exchanges it for the pixels.
	const baked = msdfBakedPages({ bytes: bytesOf("pages") });
	const pages = device.createTexture({
		label: "glyph atlas pages",
		size: [baked.width, baked.height, Math.max(1, baked.pages.length)],
		format: "rgba8unorm",
		usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
	});
	for (const [layer, page] of baked.pages.entries()) {
		device.queue.writeTexture(
			{ texture: pages, origin: [0, 0, layer] },
			new Uint8Array(page.bytes),
			{ bytesPerRow: page.width * 4 },
			[page.width, page.height],
		);
	}

	// size.xy, pixelRange, padding, effectScale.xyz, padding
	const uniforms = new Float32Array(8);
	uniforms.set([baked.width, baked.height]);
	uniforms.set(new Float32Array(bytesOf("pixelRange").buffer), 2);
	uniforms.set(new Float32Array(bytesOf("effectScale").buffer), 4);
	const uniformBuffer = createBufferWithData(
		device,
		uniforms,
		GPUBufferUsage.UNIFORM,
	);
	const glyphs = createBufferWithData(
		device,
		bytesOf("glyphs"),
		GPUBufferUsage.STORAGE,
	);

	return {
		bindGroup: device.createBindGroup({
			label: "glyph atlas",
			layout,
			entries: [
				{ binding: 0, resource: { buffer: uniformBuffer } },
				{ binding: 1, resource: { buffer: glyphs } },
				{ binding: 2, resource: pages.createView({ dimension: "2d-array" }) },
				{
					binding: 3,
					resource: device.createSampler({
						minFilter: "linear",
						magFilter: "linear",
					}),
				},
			],
		}),
		dispose: () => {
			pages.destroy();
			uniformBuffer.destroy();
			glyphs.destroy();
		},
	};
}
