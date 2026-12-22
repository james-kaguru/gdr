import { resizeCanvas } from "@site/src/utils/dom/resize-canvas";
import { mat4 } from "wgpu-matrix";
import { MsdfTextRenderer } from "./msdf-text";

// Plain WebGPU, trimmed down from
// https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf
export default class App {
	private gpuDevice: GPUDevice | null = null;
	private destroyed = false;

	async init(canvas: HTMLCanvasElement) {
		resizeCanvas(canvas);

		const adapter = await navigator.gpu?.requestAdapter();
		if (!adapter) throw new Error("WebGPU is not available");

		const gpuDevice = await adapter.requestDevice();
		this.gpuDevice = gpuDevice;
		if (this.destroyed) return this.destroy();

		gpuDevice.addEventListener("uncapturederror", (event) => {
			console.error(event.error.message);
		});

		const context = canvas.getContext("webgpu");
		if (!context) throw new Error("webgpu context not found");

		const format = navigator.gpu.getPreferredCanvasFormat();
		context.configure({ device: gpuDevice, format });

		const textRenderer = new MsdfTextRenderer(gpuDevice, format);
		const font = await textRenderer.createFont("/fonts/ya-hei-ascii-msdf.json");
		// Destroyed while the font was loading.
		if (this.destroyed) return;

		const text = textRenderer.formatText(font, "Hello World", {
			centered: true,
			pixelScale: 1 / 128,
		});

		textRenderer.updateCamera(
			mat4.perspective(
				(45 * Math.PI) / 180,
				canvas.width / canvas.height,
				0.1,
				100,
			),
			mat4.translation([0, 0, -3]),
		);

		// Nothing moves, so one frame is enough.
		const encoder = gpuDevice.createCommandEncoder();
		const pass = encoder.beginRenderPass({
			label: "main",
			colorAttachments: [
				{
					view: context.getCurrentTexture().createView(),
					clearValue: [0, 0, 0, 1],
					loadOp: "clear",
					storeOp: "store",
				},
			],
		});

		textRenderer.render(pass, text);

		pass.end();
		gpuDevice.queue.submit([encoder.finish()]);
	}

	destroy() {
		this.destroyed = true;

		// Frees every buffer and texture made from this device.
		this.gpuDevice?.destroy();
		this.gpuDevice = null;
	}
}
