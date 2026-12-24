import { resizeCanvas } from "@site/src/utils/dom/resize-canvas";
import gdr, { Gestures, OrbitControls, PerspectiveCamera } from "gdr";
import Renderer from "./renderer";

/** One line of text, drawn by the glyph renderer in ./webgpu. */
export default class App {
	device: gdr.WebGPUDevice | null = null;
	renderer: Renderer | null = null;
	loop: gdr.AnimationLoop | null = null;
	gestures: Gestures | null = null;
	controls: OrbitControls | null = null;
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

		const camera = new PerspectiveCamera({
			fov: (45 * Math.PI) / 180,
			aspect: canvas.width / canvas.height,
			near: 0.1,
			far: 100,
		});
		camera.position.set(0, 0, 5);

		const gestures = new Gestures(canvas);
		this.gestures = gestures;

		const controls = new OrbitControls(camera, gestures);
		controls.enableDamping = true;
		this.controls = controls;

		this.loop = new gdr.AnimationLoop(() => {
			controls.update();
			renderer.render(camera);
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

		// Frees the text and its buffers, so it goes before the device.
		this.renderer?.destroy();
		this.renderer = null;

		this.device?.gpuDevice.destroy();
		this.device = null;
	}
}
