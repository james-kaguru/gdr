import type gdr from "gdr";
import type { Camera } from "gdr";
import { MsdfFontAtlas } from "./basic-msdf/msdf-font-atlas";
import type { MsdfText } from "./basic-msdf/msdf-text";
import { MsdfTextRenderer } from "./basic-msdf/msdf-text-renderer";

export default class Renderer {
	device: gdr.WebGPUDevice;
	textRenderer: MsdfTextRenderer;
	text: MsdfText | null = null;

	constructor({ device }: { device: gdr.WebGPUDevice }) {
		this.device = device;
		this.textRenderer = new MsdfTextRenderer(device.gpuDevice, device.format);
	}

	async init() {
		const atlas = await MsdfFontAtlas.load("/fonts/ya-hei-ascii-msdf.json");
		const font = this.textRenderer.createFont(atlas);

		this.text = this.textRenderer.createText(font, "Hello \n World", {
			centered: true,
			fontSize: 0.35,
			color: [0, 0, 1, 1],
		});
	}

	update(camera: Camera) {
		const { viewMat, projectionMat } = camera.updateCameraMatrix();
		this.textRenderer.updateCamera(projectionMat, viewMat);
	}

	render() {
		if (!this.text) return;

		const encoder = this.device.createCommandEncoder();

		// Not encoder.renderPass: that always adds depth and 4x MSAA, which the text
		// renderer's pipeline doesn't have.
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

		this.textRenderer.render(pass, this.text);

		pass.end();

		this.device.submit([encoder]);
	}
}
