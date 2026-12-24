/** Turns glyph's portable MSDF atlas into WebGPU resources. One atlas exists per loaded font. */
import type { PortableResource } from "@pmndrs/glyph";
import { msdfBakedPages } from "@pmndrs/glyph/core";

export class Atlas {
	/** Bound as group 1 of the glyph pipeline. */
	readonly bindGroup: GPUBindGroup;
	private readonly pages: GPUTexture;
	private readonly uniforms: GPUBuffer;
	private readonly glyphs: GPUBuffer;

	/** The shape of `bindGroup`. Create it once: the glyph pipeline and every atlas share it. */
	static createLayout(device: GPUDevice): GPUBindGroupLayout {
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

	constructor(
		device: GPUDevice,
		layout: GPUBindGroupLayout,
		payload: PortableResource,
	) {
		// The payload only holds a token for the baked pages; msdfBakedPages exchanges it for the pixels.
		const baked = msdfBakedPages({ bytes: bytesOf(payload, "pages") });

		// size.xy, pixelRange, padding, effectScale.xyz, padding
		const uniforms = new Float32Array(8);
		uniforms.set([baked.width, baked.height]);
		uniforms.set(new Float32Array(bytesOf(payload, "pixelRange").buffer), 2);
		uniforms.set(new Float32Array(bytesOf(payload, "effectScale").buffer), 4);

		this.pages = createPages(device, baked);
		this.uniforms = createBufferWithData(
			device,
			uniforms,
			GPUBufferUsage.UNIFORM,
		);
		this.glyphs = createBufferWithData(
			device,
			bytesOf(payload, "glyphs"),
			GPUBufferUsage.STORAGE,
		);

		this.bindGroup = device.createBindGroup({
			label: "glyph atlas",
			layout,
			entries: [
				{ binding: 0, resource: { buffer: this.uniforms } },
				{ binding: 1, resource: { buffer: this.glyphs } },
				{
					binding: 2,
					resource: this.pages.createView({ dimension: "2d-array" }),
				},
				{
					binding: 3,
					resource: device.createSampler({
						minFilter: "linear",
						magFilter: "linear",
					}),
				},
			],
		});
	}

	dispose(): void {
		this.pages.destroy();
		this.uniforms.destroy();
		this.glyphs.destroy();
	}
}

/** Copies one named buffer out of the payload. */
function bytesOf(
	payload: PortableResource,
	name: string,
): Uint8Array<ArrayBuffer> {
	if (payload.kind !== "group")
		throw new TypeError("Expected the MSDF atlas to be a resource group");
	const member = payload.members[name];
	if (member?.kind !== "buffer")
		throw new TypeError(`MSDF atlas is missing its "${name}" buffer`);
	return new Uint8Array(member.bytes);
}

/** Creates a buffer holding `data`, which later `queue.writeBuffer` calls may update. */
function createBufferWithData(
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

/** Uploads the glyph images, one array layer per page. */
function createPages(
	device: GPUDevice,
	baked: ReturnType<typeof msdfBakedPages>,
): GPUTexture {
	const texture = device.createTexture({
		label: "glyph atlas pages",
		size: [baked.width, baked.height, Math.max(1, baked.pages.length)],
		format: "rgba8unorm",
		usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
	});
	for (const [layer, page] of baked.pages.entries()) {
		device.queue.writeTexture(
			{ texture, origin: [0, 0, layer] },
			new Uint8Array(page.bytes),
			{ bytesPerRow: page.width * 4 },
			[page.width, page.height],
		);
	}
	return texture;
}
