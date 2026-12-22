import { resizeCanvas } from "@site/src/utils/dom/resize-canvas";
import gdr, { PerspectiveCamera } from "gdr";
import Renderer from "./renderer";

export default class App {
	device: gdr.WebGPUDevice | null = null;
	destroyed = false;

	async init(canvas: HTMLCanvasElement) {
		resizeCanvas(canvas);

		const device = await gdr.createWebGPUDevice({ canvas });
		this.device = device;
		if (this.destroyed) return this.destroy();

		const renderer = new Renderer({ device });
		await renderer.init();
		// Destroyed while the font was loading.
		if (this.destroyed) return;

		const camera = new PerspectiveCamera({
			fov: (45 * Math.PI) / 180,
			aspect: canvas.width / canvas.height,
			near: 0.1,
			far: 100,
		});
		camera.position.set(0, 0, 3);

		// Nothing moves, so one frame is enough.
		renderer.render(camera);
	}

	destroy() {
		this.destroyed = true;

		// Frees every buffer and texture made from this device.
		this.device?.gpuDevice.destroy();
		this.device = null;
	}
}
