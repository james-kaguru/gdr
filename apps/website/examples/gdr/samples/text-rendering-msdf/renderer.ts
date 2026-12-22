import type gdr from "gdr";
import type { Camera } from "gdr";
import { MsdfFontAtlas } from "./basic-msdf/msdf-font-atlas";
import { MsdfFont } from "./basic-msdf/msdf-font";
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
		const font = new MsdfFont(
			this.device.gpuDevice,
			atlas,
			this.textRenderer.fontBindGroupLayout,
		);

		this.text = this.textRenderer.formatText(font, "Hello \n World", {
			centered: true,
			pixelScale: 1 / 128,
			color: [0, 0, 1, 1],
		});
	}

	render(camera: Camera) {
		if (!this.text) return;

		const { viewMat, projectionMat } = camera.updateCameraMatrix();
		this.textRenderer.updateCamera(projectionMat, viewMat);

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
