import { resizeCanvas } from "@site/src/utils/dom/resize-canvas";
import code from "./shader.wesl?static";

// Plain WebGPU on purpose: no gdr classes, so the texture steps are all in view
// before they move into the engine.
export default class App {
	gpuDevice: GPUDevice | null = null;

	async init(canvas: HTMLCanvasElement) {
		resizeCanvas(canvas);

		const ctx = canvas.getContext("webgpu");
		if (!ctx) throw new Error("webgpu context not found");

		const adapter = await navigator.gpu.requestAdapter({
			powerPreference: "high-performance",
		});
		if (!adapter) throw new Error("adapter not found");

		const gpuDevice = await adapter.requestDevice();
		this.gpuDevice = gpuDevice;

		gpuDevice.addEventListener("uncapturederror", (e) => {
			console.error(e.error.message);
		});

		const format = navigator.gpu.getPreferredCanvasFormat();
		ctx.configure({ device: gpuDevice, format });

		// The image: the browser decodes the PNG into an ImageBitmap. We never see
		// its bytes, it gets copied straight to the GPU below.
		const res = await fetch("/baboon.png");
		const imageBitmap = await createImageBitmap(await res.blob());

		// A quad covering the canvas, in clip space.
		// biome-ignore format: one vertex per line
		const positions = new Float32Array([
			-1, 1, // top left
			1, 1, // top right
			1, -1, // bottom right
			-1, -1, // bottom left
		]);

		// UVs go to 2, past the edge of the image, to show the address modes:
		// U is clamped (the right half smears the last column), V repeats.
		// biome-ignore format: one vertex per line
		const uvs = new Float32Array([
			0, 0, // top left
			2, 0, // top right
			2, 2, // bottom right
			0, 2, // bottom left
		]);

		// Triangle strip: top right, top left, bottom right, bottom left.
		const indices = new Uint32Array([1, 0, 2, 3]);

		const positionBuffer = gpuDevice.createBuffer({
			label: "position buffer",
			size: positions.byteLength,
			usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
		});
		gpuDevice.queue.writeBuffer(positionBuffer, 0, positions);

		const uvBuffer = gpuDevice.createBuffer({
			label: "uv buffer",
			size: uvs.byteLength,
			usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
		});
		gpuDevice.queue.writeBuffer(uvBuffer, 0, uvs);

		const indexBuffer = gpuDevice.createBuffer({
			label: "index buffer",
			size: indices.byteLength,
			usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
		});
		gpuDevice.queue.writeBuffer(indexBuffer, 0, indices);

		const gpuTexture = gpuDevice.createTexture({
			label: "baboon texture",
			// Not -srgb: the canvas format is not sRGB either, so the bytes pass
			// through unchanged and the colors look right.
			format: "rgba8unorm",
			size: [imageBitmap.width, imageBitmap.height],
			// copyExternalImageToTexture needs RENDER_ATTACHMENT as well as COPY_DST.
			usage:
				GPUTextureUsage.TEXTURE_BINDING |
				GPUTextureUsage.COPY_DST |
				GPUTextureUsage.RENDER_ATTACHMENT,
		});

		gpuDevice.queue.copyExternalImageToTexture(
			{ source: imageBitmap },
			{ texture: gpuTexture },
			[imageBitmap.width, imageBitmap.height],
		);
		// The GPU has its copy now, so the decoded image can go.
		imageBitmap.close();

		// How to read the texture: no data of its own, only settings.
		const sampler = gpuDevice.createSampler({
			addressModeU: "clamp-to-edge",
			addressModeV: "repeat",
			minFilter: "linear",
			magFilter: "linear",
		});

		const module = gpuDevice.createShaderModule({
			label: "texture shader",
			code,
		});

		const pipeline = gpuDevice.createRenderPipeline({
			label: "texture pipeline",
			layout: "auto",
			vertex: {
				module,
				entryPoint: "vertexMain",
				buffers: [
					{
						arrayStride: 8,
						attributes: [{ format: "float32x2", offset: 0, shaderLocation: 0 }],
					},
					{
						arrayStride: 8,
						attributes: [{ format: "float32x2", offset: 0, shaderLocation: 1 }],
					},
				],
			},
			fragment: {
				module,
				entryPoint: "fragmentMain",
				targets: [{ format }],
			},
			primitive: {
				topology: "triangle-strip",
				// Indexed strips must say the index format up front.
				stripIndexFormat: "uint32",
				cullMode: "none",
			},
		});

		const bindGroup = gpuDevice.createBindGroup({
			label: "texture bind group",
			layout: pipeline.getBindGroupLayout(0),
			entries: [
				{ binding: 0, resource: sampler },
				// Shaders read textures through a view, not the texture itself.
				{ binding: 1, resource: gpuTexture.createView({ dimension: "2d" }) },
			],
		});

		// Nothing moves, so one frame is enough.
		const encoder = gpuDevice.createCommandEncoder({
			label: "texture encoder",
		});

		const pass = encoder.beginRenderPass({
			label: "main",
			colorAttachments: [
				{
					view: ctx.getCurrentTexture().createView(),
					clearValue: { r: 0.91, g: 0.91, b: 0.91, a: 1 },
					loadOp: "clear",
					storeOp: "store",
				},
			],
		});

		pass.setPipeline(pipeline);
		pass.setBindGroup(0, bindGroup);
		pass.setVertexBuffer(0, positionBuffer);
		pass.setVertexBuffer(1, uvBuffer);
		pass.setIndexBuffer(indexBuffer, "uint32");
		pass.drawIndexed(indices.length);
		pass.end();

		gpuDevice.queue.submit([encoder.finish()]);
	}

	destroy() {
		// Frees every buffer and texture made from this device.
		this.gpuDevice?.destroy();
		this.gpuDevice = null;
	}
}
