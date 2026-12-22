import { glyph, msdf } from "@pmndrs/glyph";
import type gdr from "gdr";
import type { Camera } from "gdr";
import { defineWebGPUConfig } from "./webgpu";

function createTextHandle(device: gdr.WebGPUDevice) {
	return glyph.handle(
		"glyph-text-minimal",
		defineWebGPUConfig({ device: device.gpuDevice, format: device.format }),
	);
}

type TextHandle = ReturnType<typeof createTextHandle>;

export default class Renderer {
	device: gdr.WebGPUDevice;
	textHandle: TextHandle | null = null;

	constructor({ device }: { device: gdr.WebGPUDevice }) {
		this.device = device;
	}

	async init() {
		await glyph.init();
		const font = await glyph
			.fontFace("/fonts/inter-latin.font.glb", { format: msdf })
			.load();

		this.textHandle = createTextHandle(this.device);

		const text = this.textHandle.createText({
			font,
			text: "Hello world",
			style: { fontSize: 64, color: "#ffffff" },
			// The middle of the text sits at its position: the world's origin.
			constraints: { anchor: { x: "center", y: "middle" } },
		});
		// World units per pixel, so 64px text is 0.64 units tall.
		text.transform.scale = 0.01;
	}

	update() {
		// Shapes the text if it changed and hands it to ./webgpu. Must come before
		// encoding, because it can replace the buffers the draw uses.
		glyph.shape();
	}

	render(camera: Camera) {
		if (!this.textHandle) return;

		this.update();

		const { viewMat, projectionMat } = camera.updateCameraMatrix();
		const encoder = this.device.createCommandEncoder();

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

		this.textHandle.draw(pass, {
			viewMatrix: viewMat,
			projectionMatrix: projectionMat,
		});

		pass.end();

		this.device.submit([encoder]);
	}

	destroy() {
		this.textHandle?.dispose();
		this.textHandle = null;
	}
}
