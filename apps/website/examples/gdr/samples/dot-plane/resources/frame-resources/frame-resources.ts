import {
	type AlignedMatrix,
	type AlignedStruct,
	type BindingBuffer,
	type Camera,
	matrices,
	struct,
	type WebGPUBindGroup,
	type WebGPUDevice,
} from "gdr";

type FrameData = AlignedStruct<{
	viewMatrix: AlignedMatrix<4, 4>;
	projectionMatrix: AlignedMatrix<4, 4>;
}>;

// The same for everything drawn in a frame.
export class FrameResources {
	bindingBuffer: BindingBuffer<FrameData>;
	bindGroup: WebGPUBindGroup;

	constructor(device: WebGPUDevice) {
		this.bindingBuffer = device.createBindingBuffer({
			label: "frame binding buffer",
			usage: "uniform",
			data: struct({
				viewMatrix: matrices.mat4x4f(),
				projectionMatrix: matrices.mat4x4f(),
			}),
		});

		this.bindGroup = device.createBindGroup({
			label: "frame",
			entries: [
				{
					label: "frame",
					buffer: this.bindingBuffer,
					visibility: GPUShaderStage.VERTEX,
				},
			],
		});
	}

	update(camera: Camera) {
		const { viewMat, projectionMat } = camera.updateCameraMatrix();

		this.bindingBuffer.set({
			viewMatrix: viewMat,
			projectionMatrix: projectionMat,
		});
	}
}
