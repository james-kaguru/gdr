import { resizeCanvas } from "@site/src/utils/dom/resize-canvas";
import gdr, {
	Geometry,
	Gestures,
	gpu,
	matrices,
	OrthographicCamera,
	PanZoomControls,
	RenderPassResource,
	struct,
} from "gdr";
import { GUI } from "three/addons/libs/lil-gui.module.min.js";
import code from "./shader.wesl?static";

// In world units: at zoom 1 that is CSS pixels, with (0, 0) in the middle of the
// canvas and y up. Colors are linear.
const RECTANGLES = [
	{ center: [-110, 90], size: [160, 120], color: [0.02, 0.2, 0.8] },
	{ center: [100, 90], size: [120, 120], color: [0.8, 0.08, 0.1] },
	{ center: [-130, -80], size: [120, 140], color: [0.9, 0.45, 0.02] },
	{ center: [80, -80], size: [200, 140], color: [0.03, 0.45, 0.2] },
	// Tiny, to have something to zoom in on.
	{ center: [-40, 5], size: [4, 4], color: [0.4, 0.1, 0.7] },
];

export default class App {
	device: gdr.WebGPUDevice | null = null;
	loop: gdr.AnimationLoop | null = null;
	gestures: Gestures | null = null;
	controls: PanZoomControls | null = null;

	gui: GUI | null = null;

	async init(canvas: HTMLCanvasElement, guiContainer: HTMLElement) {
		resizeCanvas(canvas);

		const device = await gdr.createWebGPUDevice({ canvas });
		this.device = device;

		// clientWidth, not width: gestures report CSS pixels.
		const camera = new OrthographicCamera({
			width: canvas.clientWidth,
			height: canvas.clientHeight,
		});

		const gestures = new Gestures(canvas);
		const controls = new PanZoomControls(camera, gestures);

		this.gestures = gestures;
		this.controls = controls;
		this.gui = createGui(guiContainer, canvas, camera, controls);

		canvas.style.cursor = "grab";
		gestures.on("drag", ({ phase, button }) => {
			if (phase === "start" && (controls.dragToPan || button === "middle"))
				canvas.style.cursor = "grabbing";
			if (phase === "end") canvas.style.cursor = getCursor(controls);
		});

		const cameraBuffer = device.createBindingBuffer({
			label: "camera",
			usage: "uniform",
			data: struct({
				viewMatrix: matrices.mat4x4f(),
				projectionMatrix: matrices.mat4x4f(),
			}),
		});

		const rectangles = new RenderPassResource(device, {
			label: "rectangles",
			shader: { source: code },
			// One square, drawn once per rectangle.
			geometry: new Geometry({
				label: "rectangle",
				topology: "triangle-strip",
				vertexCount: 4,
				instanceCount: RECTANGLES.length,
				vertexArrays: [
					{
						label: "corners",
						stepMode: "vertex",
						attr: {
							corner: gpu.vAttrf32(
								new Float32Array([-0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, 0.5]),
								2,
							),
						},
					},
					{
						label: "rectangles",
						stepMode: "instance",
						attr: {
							center: gpu.vAttrf32(
								new Float32Array(RECTANGLES.flatMap((r) => r.center)),
								2,
							),
							size: gpu.vAttrf32(
								new Float32Array(RECTANGLES.flatMap((r) => r.size)),
								2,
							),
							color: gpu.vAttrf32(
								new Float32Array(RECTANGLES.flatMap((r) => r.color)),
								3,
							),
						},
					},
				],
			}),
			bindGroups: [
				{
					label: "camera",
					entries: [
						{
							label: "camera",
							buffer: cameraBuffer,
							visibility: GPUShaderStage.VERTEX,
						},
					],
				},
			],
		});

		this.loop = new gdr.AnimationLoop(() => {
			// The controls already moved the camera, so there is nothing to update.
			const { viewMat, projectionMat } = camera.updateCameraMatrix();
			cameraBuffer.set({
				viewMatrix: viewMat,
				projectionMatrix: projectionMat,
			});

			const encoder = device.createCommandEncoder();

			encoder.renderPass({ label: "main" }, (pass) => {
				rectangles.runPass(pass);
			});

			device.submit([encoder]);
		}).start();
	}

	destroy() {
		this.loop?.stop();
		this.loop = null;

		this.gui?.destroy();
		this.gui = null;

		this.controls?.dispose();
		this.controls = null;

		this.gestures?.dispose();
		this.gestures = null;

		// Frees every buffer and texture made from this device.
		this.device?.gpuDevice.destroy();
		this.device = null;
	}
}

function createGui(
	container: HTMLElement,
	canvas: HTMLCanvasElement,
	camera: OrthographicCamera,
	controls: PanZoomControls,
) {
	const gui = new GUI({ container, title: "Pan and zoom", width: 220 });

	const actions = {
		reset() {
			camera.zoom = 1;
			camera.translate(-camera.position.x, -camera.position.y);
		},
	};

	gui
		.add(controls, "dragToPan")
		.name("drag to pan")
		.onChange(() => {
			canvas.style.cursor = getCursor(controls);
		});
	gui.add(controls, "zoomSpeed", 0.25, 4, 0.05).name("zoom speed");
	gui.add(controls, "scrollSpeed", 0.25, 4, 0.05).name("scroll speed");
	// Read only, it follows the camera.
	gui.add(camera, "zoom").decimals(2).listen().disable();
	gui.add(actions, "reset").name("reset view");

	return gui;
}

function getCursor(controls: PanZoomControls) {
	return controls.dragToPan ? "grab" : "default";
}
