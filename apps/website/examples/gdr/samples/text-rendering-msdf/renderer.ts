import type gdr from "gdr";
import {
	type AlignedMatrix,
	type AlignedStruct,
	type BindingBuffer,
	type Camera,
	matrices,
	struct,
} from "gdr";
import { MsdfFont } from "./basic-msdf/msdf-font";
import { MsdfText } from "./basic-msdf/msdf-text";
import { MsdfTextRenderer } from "./basic-msdf/msdf-text-renderer";

type CameraData = AlignedStruct<{
	projection: AlignedMatrix<4, 4>;
	view: AlignedMatrix<4, 4>;
}>;

export default class Renderer {
	device: gdr.WebGPUDevice;
	cameraBuffer: BindingBuffer<CameraData>;
	textRenderer: MsdfTextRenderer;
	text: MsdfText | null = null;

	constructor({ device }: { device: gdr.WebGPUDevice }) {
		this.device = device;

		this.cameraBuffer = device.createBindingBuffer({
			label: "camera",
			usage: "uniform",
			data: struct({
				projection: matrices.mat4x4f(),
				view: matrices.mat4x4f(),
			}),
		});

		const cameraBindGroup = device.createBindGroup({
			label: "camera",
			entries: [
				{
					label: "camera",
					buffer: this.cameraBuffer,
					visibility: GPUShaderStage.VERTEX,
				},
			],
		});

		this.textRenderer = new MsdfTextRenderer(
			device.gpuDevice,
			device.format,
			cameraBindGroup,
		);
	}

	async init() {
		const font = await MsdfFont.load("/fonts/ya-hei-ascii-msdf.json");

		this.text = new MsdfText(font, "Hello \n World", {
			centered: true,
			fontSize: 0.35,
			color: [0, 0, 1, 1],
		});
	}

	update(camera: Camera) {
		const { viewMat, projectionMat } = camera.updateCameraMatrix();
		this.cameraBuffer.set({ projection: projectionMat, view: viewMat });
		this.cameraBuffer.update();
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
