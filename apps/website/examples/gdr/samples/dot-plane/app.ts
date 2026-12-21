import { resizeCanvas } from "@site/src/utils/dom/resize-canvas";
import gdr, { Gestures, OrbitControls, PerspectiveCamera } from "gdr";
import Renderer from "./renderer";

export default class App {
	loop: gdr.AnimationLoop | null = null;
	gestures: Gestures | null = null;
	controls: OrbitControls | null = null;

	async init(canvas: HTMLCanvasElement) {
		resizeCanvas(canvas);

		const device = await gdr.createWebGPUDevice({ canvas });
		const renderer = new Renderer({ device });

		const camera = new PerspectiveCamera({
			fov: (45 * Math.PI) / 180,
			aspect: canvas.width / canvas.height,
			near: 0.1,
			far: 60,
		});
		// Low above the plane, so it runs off towards the horizon.
		camera.position.set(0, 3, 10);

		const gestures = new Gestures(canvas);
		const controls = new OrbitControls(camera, gestures);
		// Stay in front of the camera's far plane.

		// Panning would move the plane out of the center.
		controls.panSpeed = 0;
		controls.enableDamping = true;

		this.gestures = gestures;
		this.controls = controls;

		this.loop = new gdr.AnimationLoop((_delta, elapsed) => {
			controls.update();
			renderer.render(camera, elapsed);
		}).start();
	}

	destroy() {
		this.loop?.stop();
		this.loop = null;

		this.controls?.dispose();
		this.controls = null;

		this.gestures?.dispose();
		this.gestures = null;
	}
}
