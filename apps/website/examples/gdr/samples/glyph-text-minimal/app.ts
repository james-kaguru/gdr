import { resizeCanvas } from "@site/src/utils/dom/resize-canvas";
import gdr from "gdr";
import Renderer from "./renderer";

/** One line of text, drawn by the glyph renderer in ./webgpu. */
export default class App {
	device: gdr.WebGPUDevice | null = null;
	renderer: Renderer | null = null;
	loop: gdr.AnimationLoop | null = null;
	destroyed = false;

	async init(canvas: HTMLCanvasElement) {
		resizeCanvas(canvas);

		const device = await gdr.createWebGPUDevice({ canvas });
		this.device = device;

		const renderer = new Renderer({ device });
		await renderer.init();
		this.renderer = renderer;

		// Destroyed while waiting: destroy() ran before all of this existed, so
		// run it again.
		if (this.destroyed) return this.destroy();

		this.loop = new gdr.AnimationLoop(() => {
			renderer.render();
		}).start();
	}

	destroy() {
		this.destroyed = true;

		this.loop?.stop();
		this.loop = null;

		// Frees the text and its buffers, so it goes before the device.
		this.renderer?.destroy();
		this.renderer = null;

		this.device?.gpuDevice.destroy();
		this.device = null;
	}
}
