import {
	type AlignedMatrix,
	type AlignedStruct,
	type BindingBuffer,
	type Camera,
	matrices,
	type Rect,
	struct,
	type WebGPUBindGroup,
	type WebGPUDevice,
} from "gdr";
import { RectRenderer } from "./resources/rect-renderer";

type CameraData = AlignedStruct<{
	viewMatrix: AlignedMatrix<4, 4>;
	projectionMatrix: AlignedMatrix<4, 4>;
}>;

interface RendererProps {
	rects: Rect[];
}

export default class Renderer {
	device: WebGPUDevice;
	cameraBuffer: BindingBuffer<CameraData>;
	cameraBindGroup: WebGPUBindGroup;
	rectRenderer: RectRenderer;

	constructor(device: WebGPUDevice, props: RendererProps) {
		this.device = device;

		this.cameraBuffer = device.createBindingBuffer({
			label: "camera",
			usage: "uniform",
			data: struct({
				viewMatrix: matrices.mat4x4f(),
				projectionMatrix: matrices.mat4x4f(),
			}),
		});

		this.cameraBindGroup = device.createBindGroup({
			label: "camera",
			entries: [
				{
					label: "camera",
					buffer: this.cameraBuffer,
					visibility: GPUShaderStage.VERTEX,
				},
			],
		});

		this.rectRenderer = new RectRenderer(device, {
			cameraBindGroup: this.cameraBindGroup,
			rects: props.rects,
		});
	}

	render(camera: Camera) {
		const { viewMat, projectionMat } = camera.updateCameraMatrix();
		this.cameraBuffer.set({
			viewMatrix: viewMat,
			projectionMatrix: projectionMat,
		});

		this.rectRenderer.update();

		const encoder = this.device.createCommandEncoder();

		encoder.renderPass({ label: "main" }, (pass) => {
			this.rectRenderer.runPass(pass);
		});

		this.device.submit([encoder]);
	}
}
