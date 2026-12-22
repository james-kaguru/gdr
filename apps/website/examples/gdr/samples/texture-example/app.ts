import { resizeCanvas } from "@site/src/utils/dom/resize-canvas";
import gdr, { Geometry, gpu } from "gdr";
import code from "./shader.wesl?static";

// gdr does the device, buffers, shader, pipeline and pass. The texture, the
// sampler and their bind group are still plain WebGPU: gdr's bind groups only
// take buffers so far.
export default class App {
	device: gdr.WebGPUDevice | null = null;

	async init(canvas: HTMLCanvasElement) {
		resizeCanvas(canvas);

		const device = await gdr.createWebGPUDevice({ canvas });
		this.device = device;
		const { gpuDevice } = device;

		// The image: the browser decodes the PNG into an ImageBitmap. We never see
		// its bytes, it gets copied straight to the GPU below.
		const res = await fetch("/baboon.png");
		const imageBitmap = await createImageBitmap(await res.blob());

		// A quad covering the canvas. A triangle strip without indices: each
		// vertex makes a triangle with the two before it.
		const quad = new Geometry({
			label: "quad",
			topology: "triangle-strip",
			vertexCount: 4,
			vertexArrays: [
				{
					label: "vertices",
					stepMode: "vertex",
					attr: {
						// prettier-ignore
						position: gpu.vAttrf32(new Float32Array([
							-1, 1, // top left
							1, 1, // top right
							-1, -1, // bottom left
							1, -1, // bottom right
						]), 2),
						// UVs go to 2, past the edge of the image, to show the address
						// modes: U is clamped (the right half smears the last column),
						// V repeats.
						// prettier-ignore
						uv: gpu.vAttrf32(new Float32Array([
							0, 0, // top left
							2, 0, // top right
							0, 2, // bottom left
							2, 2, // bottom right
						]), 2),
					},
				},
			],
		});

		// One interleaved buffer; position gets @location(0), uv @location(1).
		const vertexBuffers = device.createVertexBuffers({
			label: quad.label,
			data: quad.vertexArrays,
			vertexCount: quad.vertexCount,
		});

		const gpuTexture = gpuDevice.createTexture({
			label: "baboon texture",
			// -srgb, because gdr draws into an sRGB view of the canvas: sampling turns
			// the photo's sRGB bytes into linear values, and writing turns them back.
			format: "rgba8unorm-srgb",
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
			label: "baboon sampler",
			addressModeU: "clamp-to-edge",
			addressModeV: "repeat",
			minFilter: "linear",
			magFilter: "linear",
		});

		// gdr pipelines use explicit layouts, not "auto", so the layout is written
		// out here. This is what WebGPUBindGroup does for buffers.
		const bindGroupLayout = gpuDevice.createBindGroupLayout({
			label: "texture bind group layout",
			entries: [
				{ binding: 0, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
				{ binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: {} },
			],
		});

		const gpuBindGroup = gpuDevice.createBindGroup({
			label: "texture bind group",
			layout: bindGroupLayout,
			entries: [
				{ binding: 0, resource: sampler },
				// Shaders read textures through a view, not the texture itself.
				{ binding: 1, resource: gpuTexture.createView() },
			],
		});

		const pipelineLayout = device.createPipelineLayout({
			label: "texture",
			bindGroupLayouts: [bindGroupLayout],
		});

		const shaderModule = device.createShaderModule({
			label: "texture",
			source: code,
		});

		// 4x MSAA and the depth test come with every gdr pipeline.
		const pipeline = device.createRenderPipeline({
			label: "texture",
			shaderModule,
			entryPoints: { vertex: "vertexMain", fragment: "fragmentMain" },
			vertexLayouts: vertexBuffers.layouts,
			layout: pipelineLayout,
			topology: quad.topology,
		});

		// Nothing moves, so one frame is enough.
		const encoder = device.createCommandEncoder();

		encoder.renderPass({ label: "main" }, (pass) => {
			pipeline.bindTo(pass);
			pass.setBindGroup(0, gpuBindGroup);
			vertexBuffers.bindTo(pass);
			pass.draw(vertexBuffers.vertexCount);
		});

		device.submit([encoder]);
	}

	destroy() {
		// Frees every buffer and texture made from this device.
		this.device?.gpuDevice.destroy();
		this.device = null;
	}
}
