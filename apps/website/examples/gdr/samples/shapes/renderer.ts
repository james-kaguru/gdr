import {
	type AlignedMatrix,
	type AlignedStruct,
	type BindingBuffer,
	type Camera,
	matrices,
	struct,
	type WebGPUDevice,
} from "gdr";

type CameraData = AlignedStruct<{
	viewMatrix: AlignedMatrix<4, 4>;
	projectionMatrix: AlignedMatrix<4, 4>;
}>;

export default class Renderer {
	device: WebGPUDevice;
	cameraBuffer: BindingBuffer<CameraData>;

	constructor(device: WebGPUDevice) {
		this.device = device;

		this.cameraBuffer = device.createBindingBuffer({
			label: "camera",
			usage: "uniform",
			data: struct({
				viewMatrix: matrices.mat4x4f(),
				projectionMatrix: matrices.mat4x4f(),
			}),
		});
	}

	render(camera: Camera) {
		const { viewMat, projectionMat } = camera.updateCameraMatrix();
		this.cameraBuffer.set({
			viewMatrix: viewMat,
			projectionMatrix: projectionMat,
		});

		const encoder = this.device.createCommandEncoder();

		encoder.renderPass({ label: "main" }, () => {});

		this.device.submit([encoder]);
	}
}
