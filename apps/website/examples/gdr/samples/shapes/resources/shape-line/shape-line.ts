import {
	type AlignedMatrix,
	type AlignedScalar,
	type AlignedStruct,
	type AlignedVec,
	type BindingBuffer,
	LineGeometry,
	gpu,
	matrices,
	PREMULTIPLIED_ALPHA_BLEND,
	RenderPassResource,
	type Shape2D,
	struct,
	type Vec4,
	type WebGPUBindGroup,
	type WebGPUDevice,
} from "gdr";
import { toPaint } from "../to-paint";
import shaderCode from "./shape-line.wesl?static";

type ShapeData = AlignedStruct<{
	modelMatrix: AlignedMatrix<4, 4>;
	stroke: AlignedVec<Vec4>;
	strokeWidth: AlignedScalar<Float32Array<ArrayBuffer>>;
	pixelStroke: AlignedScalar<Uint32Array<ArrayBuffer>>;
}>;

interface ShapeLineProps {
	cameraBindGroup: WebGPUBindGroup;
	shape: Shape2D;
}

export class ShapeLine {
	readonly shape: Shape2D;

	private shapeBuffer: BindingBuffer<ShapeData>;
	private renderPassResource: RenderPassResource;

	constructor(device: WebGPUDevice, props: ShapeLineProps) {
		this.shape = props.shape;

		this.shapeBuffer = device.createBindingBuffer({
			label: "shape line",
			usage: "uniform",
			data: struct({
				modelMatrix: matrices.mat4x4f(),
				stroke: gpu.vec4f(),
				strokeWidth: gpu.f32(),
				pixelStroke: gpu.u32(),
			}),
		});

		this.renderPassResource = new RenderPassResource(device, {
			label: "shape line",
			shader: { source: shaderCode },
			blend: PREMULTIPLIED_ALPHA_BLEND,
			geometry: new LineGeometry({
				label: "shape line",
				path: this.shape.getPath(),
			}),
			externalBindGroups: [props.cameraBindGroup],
			bindGroups: [
				{
					label: "shape",
					entries: [
						{
							label: "shape",
							buffer: this.shapeBuffer,
							visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
						},
					],
				},
			],
		});
	}

	update() {
		this.shapeBuffer.set({
			modelMatrix: this.shape.updateModelMatrix(),
			stroke: toPaint(this.shape.stroke, this.shape.opacity),
			strokeWidth: Math.max(0, this.shape.strokeWidth),
			pixelStroke: this.shape.pixelStroke ? 1 : 0,
		});
	}

	runPass(renderPass: GPURenderPassEncoder) {
		this.renderPassResource.runPass(renderPass);
	}
}
