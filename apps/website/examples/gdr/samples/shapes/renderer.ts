import {
	type AlignedMatrix,
	type AlignedScalar,
	type AlignedStruct,
	type BindingBuffer,
	gpu,
	matrices,
	type OrthographicCamera,
	Rect,
	type Shape2D,
	struct,
	type WebGPUBindGroup,
	type WebGPUDevice,
} from "gdr";
import { RectRenderer } from "./resources/rect-renderer";
import { ShapeFill } from "./resources/shape-fill";
import { ShapeLine } from "./resources/shape-line";

type CameraData = AlignedStruct<{
	viewMatrix: AlignedMatrix<4, 4>;
	projectionMatrix: AlignedMatrix<4, 4>;
	pixelSize: AlignedScalar<Float32Array<ArrayBuffer>>;
}>;

interface RendererProps {
	rects: Rect[];
	shapes: Shape2D[];
}

export default class Renderer {
	device: WebGPUDevice;
	cameraBuffer: BindingBuffer<CameraData>;
	cameraBindGroup: WebGPUBindGroup;
	rectRenderer: RectRenderer;
	shapeLayers: (ShapeFill | ShapeLine)[];

	constructor(device: WebGPUDevice, props: RendererProps) {
		this.device = device;

		this.cameraBuffer = device.createBindingBuffer({
			label: "camera",
			usage: "uniform",
			data: struct({
				viewMatrix: matrices.mat4x4f(),
				projectionMatrix: matrices.mat4x4f(),
				pixelSize: gpu.f32(),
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

		this.shapeLayers = props.shapes.flatMap((shape) => {
			const { cameraBindGroup } = this;
			const line = new ShapeLine(device, { cameraBindGroup, shape });

			if (shape instanceof Rect)
				return [new ShapeFill(device, { cameraBindGroup, shape }), line];

			return [line];
		});
	}

	render(camera: OrthographicCamera) {
		const { viewMat, projectionMat } = camera.updateCameraMatrix();
		this.cameraBuffer.set({
			viewMatrix: viewMat,
			projectionMatrix: projectionMat,
			pixelSize: 1 / camera.zoom,
		});

		this.rectRenderer.update();
		for (const layer of this.shapeLayers) layer.update();

		const encoder = this.device.createCommandEncoder();

		encoder.renderPass({ label: "main" }, (pass) => {
			this.rectRenderer.runPass(pass);
			for (const layer of this.shapeLayers) layer.runPass(pass);
		});

		this.device.submit([encoder]);
	}
}
