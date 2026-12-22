import { glyph, msdf } from "@pmndrs/glyph";
import { AnimationLoop } from "gdr";
import { defineWebGPUConfig } from "./webgpu";

/** One line of text, drawn by the WebGPU renderer in ./webgpu. */
export default class App {
	device: GPUDevice | null = null;
	handle: { dispose(): void } | null = null;
	loop: AnimationLoop | null = null;
	destroyed = false;

	async init(canvas: HTMLCanvasElement) {
		const adapter = await navigator.gpu?.requestAdapter();
		if (!adapter) throw new Error("This example needs WebGPU.");

		const device = await adapter.requestDevice();
		this.device = device;

		// Start the Wasm engine that shapes the text, and load the font. The font
		// was baked ahead of time: its glyphs are already in an MSDF atlas.
		await glyph.init();
		const font = await glyph
			.fontFace("/fonts/inter-latin.font.glb", { format: msdf })
			.load();

		// Destroyed while waiting: destroy() may have run before the device
		// existed, so run it again.
		if (this.destroyed) return this.destroy();

		const context = canvas.getContext("webgpu")!;
		const format = navigator.gpu.getPreferredCanvasFormat();
		context.configure({ device, format, alphaMode: "opaque" });

		// A handle owns the texts and our renderer. Its name must be unique on the
		// page until the handle is disposed.
		const handle = glyph.handle(
			"glyph-text-minimal",
			defineWebGPUConfig({ device, format }),
		);
		this.handle = handle;

		const text = handle.createText({
			font,
			text: "Hello world",
			style: { fontSize: 64, color: "#ffffff" },
		});
		// CSS pixels from the top left of the canvas.
		text.transform.x = 40;
		text.transform.y = 40;

		const { clientWidth: width, clientHeight: height } = canvas;
		canvas.width = Math.round(width * devicePixelRatio);
		canvas.height = Math.round(height * devicePixelRatio);

		this.loop = new AnimationLoop(() => {
			// Shapes the text if it changed and hands it to the renderer. Must come
			// before encoding, because it can replace the buffers the draw uses.
			glyph.shape();

			const encoder = device.createCommandEncoder();
			const pass = encoder.beginRenderPass({
				colorAttachments: [
					{
						view: context.getCurrentTexture().createView(),
						clearValue: [0, 0, 0, 1],
						loadOp: "clear",
						storeOp: "store",
					},
				],
			});
			handle.draw(pass, { width, height });
			pass.end();
			device.queue.submit([encoder.finish()]);
		}).start();
	}

	destroy() {
		this.destroyed = true;

		this.loop?.stop();
		this.loop = null;

		// Frees the text and the renderer's buffers, so it goes before the device.
		this.handle?.dispose();
		this.handle = null;

		this.device?.destroy();
		this.device = null;
	}
}
