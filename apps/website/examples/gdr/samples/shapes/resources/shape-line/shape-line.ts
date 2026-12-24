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

const LINE_JOINS = { miter: 0, round: 1, bevel: 2 };
const LINE_CAPS = { butt: 0, round: 1, square: 2 };

type ShapeData = AlignedStruct<{
	modelMatrix: AlignedMatrix<4, 4>;
	stroke: AlignedVec<Vec4>;
	strokeWidth: AlignedScalar<Float32Array<ArrayBuffer>>;
	pixelStroke: AlignedScalar<Uint32Array<ArrayBuffer>>;
	lineJoin: AlignedScalar<Uint32Array<ArrayBuffer>>;
	lineCap: AlignedScalar<Uint32Array<ArrayBuffer>>;
}>;

interface ShapeLineProps {
	cameraBindGroup: WebGPUBindGroup;
	shape: Shape2D;
}

export class ShapeLine {
	readonly shape: Shape2D;

	private shapeBuffer: BindingBuffer<ShapeData>;
	private renderPassResource: RenderPassResource;
	private version: number;

	constructor(device: WebGPUDevice, props: ShapeLineProps) {
		this.shape = props.shape;
		this.version = this.shape.version;

		this.shapeBuffer = device.createBindingBuffer({
			label: "shape line",
			usage: "uniform",
			data: struct({
				modelMatrix: matrices.mat4x4f(),
				stroke: gpu.vec4f(),
				strokeWidth: gpu.f32(),
				pixelStroke: gpu.u32(),
				lineJoin: gpu.u32(),
				lineCap: gpu.u32(),
			}),
		});

		this.renderPassResource = new RenderPassResource(device, {
			label: "shape line",
			shader: { source: shaderCode },
			blend: PREMULTIPLIED_ALPHA_BLEND,
			geometry: this.createGeometry(),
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
		if (this.version !== this.shape.version) {
			this.version = this.shape.version;
			this.renderPassResource.setGeometry(this.createGeometry());
		}

		this.shapeBuffer.set({
			modelMatrix: this.shape.updateModelMatrix(),
			stroke: toPaint(this.shape.stroke, this.shape.opacity),
			strokeWidth: Math.max(0, this.shape.strokeWidth),
			pixelStroke: this.shape.pixelStroke ? 1 : 0,
			lineJoin: LINE_JOINS[this.shape.lineJoin],
			lineCap: LINE_CAPS[this.shape.lineCap],
		});
	}

	private createGeometry() {
		return new LineGeometry({
			label: "shape line",
			path: this.shape.getPath(),
		});
	}

	runPass(renderPass: GPURenderPassEncoder) {
		this.renderPassResource.runPass(renderPass);
	}
}
