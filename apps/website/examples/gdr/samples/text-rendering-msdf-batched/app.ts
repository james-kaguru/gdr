import { resizeCanvas } from "@site/src/utils/dom/resize-canvas";
import gdr, { Gestures, OrbitControls, PerspectiveCamera } from "gdr";
import Renderer from "./renderer";

export default class App {
	device: gdr.WebGPUDevice | null = null;
	loop: gdr.AnimationLoop | null = null;
	gestures: Gestures | null = null;
	controls: OrbitControls | null = null;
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
			far: 200,
		});
		camera.position.set(0, 0, 15);

		const gestures = new Gestures(canvas);
		this.gestures = gestures;

		const controls = new OrbitControls(camera, gestures);
		controls.enableDamping = true;
		this.controls = controls;

		this.loop = new gdr.AnimationLoop(() => {
			controls.update();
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
