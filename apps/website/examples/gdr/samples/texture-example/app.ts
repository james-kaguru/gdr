import { resizeCanvas } from "@site/src/utils/dom/resize-canvas";
import gdr, { Geometry, gpu, RenderPassResource, TextureLoader } from "gdr";
import code from "./shader.wesl?static";

export default class App {
	device: gdr.WebGPUDevice | null = null;

	async init(canvas: HTMLCanvasElement) {
		resizeCanvas(canvas);

		const device = await gdr.createWebGPUDevice({ canvas });
		this.device = device;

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

		const texture = await new TextureLoader(device).load({
			label: "baboon",
			// -srgb to match the sRGB view of the canvas gdr draws into.
			format: "rgba8unorm-srgb",
			url: "/baboon.png",
		});

		const sampler = device.createSampler({
			label: "baboon sampler",
			filter: "linear",
			addressModeU: "clamp-to-edge",
			addressModeV: "repeat",
		});

		const texturedQuad = new RenderPassResource(device, {
			label: "textured quad",
			shader: { source: code },
			geometry: quad,
			bindGroups: [
				{
					label: "texture",
					entries: [
						{ label: "sampler", sampler, visibility: GPUShaderStage.FRAGMENT },
						{ label: "texture", texture, visibility: GPUShaderStage.FRAGMENT },
					],
				},
			],
		});

		// Nothing moves, so one frame is enough.
		const encoder = device.createCommandEncoder();

		encoder.renderPass({ label: "main" }, (pass) => {
			texturedQuad.runPass(pass);
		});

		device.submit([encoder]);
	}

	destroy() {
		// Frees every buffer and texture made from this device.
		this.device?.gpuDevice.destroy();
		this.device = null;
	}
}
