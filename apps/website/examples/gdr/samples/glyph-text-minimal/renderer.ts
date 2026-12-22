import { glyph, msdf } from "@pmndrs/glyph";
import type gdr from "gdr";
import { defineWebGPUConfig } from "./webgpu";

// A handle owns the texts and the renderer in ./webgpu. Its name must be unique
// on the page until the handle is disposed.
function createTextHandle(device: gdr.WebGPUDevice) {
	return glyph.handle(
		"glyph-text-minimal",
		defineWebGPUConfig({ device: device.gpuDevice, format: device.format }),
	);
}

export default class Renderer {
	device: gdr.WebGPUDevice;
	textHandle: ReturnType<typeof createTextHandle> | null = null;

	constructor({ device }: { device: gdr.WebGPUDevice }) {
		this.device = device;
	}

	/** Call once, and wait for it before the first render(). */
	async init() {
		// Start the Wasm engine that shapes the text, and load the font. The font
		// was baked ahead of time: its glyphs are already in an MSDF atlas.
		await glyph.init();
		const font = await glyph
			.fontFace("/fonts/inter-latin.font.glb", { format: msdf })
			.load();

		this.textHandle = createTextHandle(this.device);

		const text = this.textHandle.createText({
			font,
			text: "Hello world",
			style: { fontSize: 64, color: "#ffffff" },
		});
		// CSS pixels from the top left of the canvas.
		text.transform.x = 40;
		text.transform.y = 40;
	}

	render() {
		if (!this.textHandle) return;

		// Shapes the text if it changed and hands it to ./webgpu. Must come before
		// encoding, because it can replace the buffers the draw uses.
		glyph.shape();

		const { clientWidth: width, clientHeight: height } = this.device.canvas;
		const encoder = this.device.createCommandEncoder();

		// Not encoder.renderPass(): it always adds depth and multisampling, and the
		// pipelines in ./webgpu have neither.
		const pass = encoder.gpuEncoder.beginRenderPass({
			label: "main",
			colorAttachments: [
				{
					view: this.device.ctx.getCurrentTexture().createView(),
					clearValue: [0, 0, 0, 1],
					loadOp: "clear",
					storeOp: "store",
				},
			],
		});
		this.textHandle.draw(pass, { width, height });
		pass.end();

		this.device.submit([encoder]);
	}

	destroy() {
		this.textHandle?.dispose();
		this.textHandle = null;
	}
}
