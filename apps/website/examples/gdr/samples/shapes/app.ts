import { resizeCanvas } from "@site/src/utils/dom/resize-canvas";
import gdr, {
	Gestures,
	Line,
	OrthographicCamera,
	PanZoomControls,
	Rect,
	type Vec2,
} from "gdr";
import Renderer from "./renderer";

export default class App {
	device: gdr.WebGPUDevice | null = null;
	loop: gdr.AnimationLoop | null = null;
	gestures: Gestures | null = null;
	controls: PanZoomControls | null = null;

	rect: Rect | null = null;
	pathRect: Rect | null = null;
	lines: Line[] = [];

	async init(canvas: HTMLCanvasElement) {
		resizeCanvas(canvas);

		const device = await gdr.createWebGPUDevice({ canvas });
		this.device = device;

		const camera = new OrthographicCamera({
			width: canvas.clientWidth,
			height: canvas.clientHeight,
		});

		const gestures = new Gestures(canvas);
		const controls = new PanZoomControls(camera, gestures);

		this.gestures = gestures;
		this.controls = controls;

		canvas.style.cursor = "grab";
		gestures.on("drag", ({ phase }) => {
			if (phase === "start") canvas.style.cursor = "grabbing";
			if (phase === "end") canvas.style.cursor = "grab";
		});

		this.rect = new Rect({
			x: -100,
			y: -50,
			width: 200,
			height: 100,
			borderRadius: 16,
			fill: "#3b82f6",
			stroke: "#1e3a8a",
			strokeWidth: 4,
		});

		this.pathRect = new Rect({
			x: -100,
			y: -180,
			width: 200,
			height: 100,
			borderRadius: 16,
			fill: "#f97316",
			stroke: "#7c2d12",
			strokeWidth: 4,
			pixelStroke: true,
		});

		const linePoints: Vec2[] = [
			[-50, 0],
			[0, 80],
			[50, 0],
		];
		const lineProps = {
			points: linePoints,
			y: 100,
			stroke: "#16a34a",
			strokeWidth: 20,
		};

		this.lines = [
			new Line({ ...lineProps, x: -160 }),
			new Line({ ...lineProps, x: 0, lineJoin: "round", lineCap: "round" }),
			new Line({ ...lineProps, x: 160, lineJoin: "bevel", lineCap: "square" }),
		];

		const renderer = new Renderer(device, {
			rects: [this.rect],
			shapes: [this.pathRect, ...this.lines],
		});

		this.loop = new gdr.AnimationLoop(() => {
			renderer.render(camera);
		}).start();
	}

	destroy() {
		this.loop?.stop();
		this.loop = null;

		this.controls?.dispose();
		this.controls = null;

		this.gestures?.dispose();
		this.gestures = null;

		this.device?.gpuDevice.destroy();
		this.device = null;
	}
}
