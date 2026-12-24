import {
	type AlignedMatrix,
	type AlignedStruct,
	type AlignedVec,
	type BindingBuffer,
	FillGeometry,
	gpu,
	matrices,
	PREMULTIPLIED_ALPHA_BLEND,
	type Rect,
	RenderPassResource,
	struct,
	type Vec4,
	type WebGPUBindGroup,
	type WebGPUDevice,
} from "gdr";
import { toPaint } from "../to-paint";
import shaderCode from "./shape-fill.wesl?static";

type ShapeData = AlignedStruct<{
	modelMatrix: AlignedMatrix<4, 4>;
	fill: AlignedVec<Vec4>;
}>;

interface ShapeFillProps {
	cameraBindGroup: WebGPUBindGroup;
	shape: Rect;
}

export class ShapeFill {
	readonly shape: Rect;

	private shapeBuffer: BindingBuffer<ShapeData>;
	private renderPassResource: RenderPassResource;
	private version: number;

	constructor(device: WebGPUDevice, props: ShapeFillProps) {
		this.shape = props.shape;
		this.version = this.shape.version;

		this.shapeBuffer = device.createBindingBuffer({
			label: "shape fill",
			usage: "uniform",
			data: struct({ modelMatrix: matrices.mat4x4f(), fill: gpu.vec4f() }),
		});

		this.renderPassResource = new RenderPassResource(device, {
			label: "shape fill",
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
			fill: toPaint(this.shape.fill, this.shape.opacity),
		});
	}

	private createGeometry() {
		return new FillGeometry({
			label: "shape fill",
			path: this.shape.getPath(),
		});
	}

	runPass(renderPass: GPURenderPassEncoder) {
		this.renderPassResource.runPass(renderPass);
	}
}
