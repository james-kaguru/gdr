import { resizeCanvas } from "@site/src/utils/dom/resize-canvas";
import gdr, { Gestures, OrthographicCamera, PanZoomControls } from "gdr";
import Renderer from "./renderer";

export default class App {
	device: gdr.WebGPUDevice | null = null;
	loop: gdr.AnimationLoop | null = null;
	gestures: Gestures | null = null;
	controls: PanZoomControls | null = null;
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

		// clientWidth, not width: gestures report CSS pixels.
		const camera = new OrthographicCamera({
			width: canvas.clientWidth,
			height: canvas.clientHeight,
		});

		const gestures = new Gestures(canvas);
		this.gestures = gestures;

		this.controls = new PanZoomControls(camera, gestures);

		this.loop = new gdr.AnimationLoop(() => {
			renderer.update(camera);
			renderer.render();
		}).start();
	}

	destroy() {
		this.destroyed = true;

		this.loop?.stop();
		this.loop = null;

		this.controls?.dispose();
		this.controls = null;

		this.gestures?.dispose();
		this.gestures = null;

		// Frees every buffer and texture made from this device.
		this.device?.gpuDevice.destroy();
		this.device = null;
	}
}
