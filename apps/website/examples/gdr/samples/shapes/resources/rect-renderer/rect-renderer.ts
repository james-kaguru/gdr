import {
	type AlignedArray,
	type AlignedMatrix,
	type AlignedScalar,
	type AlignedStruct,
	type AlignedVec,
	type BindingBuffer,
	type Color,
	Geometry,
	gpu,
	matrices,
	PREMULTIPLIED_ALPHA_BLEND,
	type Rect,
	RenderPassResource,
	struct,
	type Vec2,
	type Vec4,
	type WebGPUBindGroup,
	type WebGPUDevice,
} from "gdr";
import shaderCode from "./rect.wesl?static";

type RectInstance = AlignedStruct<{
	modelMatrix: AlignedMatrix<4, 4>;
	size: AlignedVec<Vec2>;
	strokeWidth: AlignedScalar<Float32Array<ArrayBuffer>>;
	radii: AlignedVec<Vec4>;
	fill: AlignedVec<Vec4>;
	stroke: AlignedVec<Vec4>;
}>;

type RectsData = AlignedArray<RectInstance>;

interface RectRendererProps {
	cameraBindGroup: WebGPUBindGroup;
	rects: Rect[];
}

export class RectRenderer {
	readonly rects: Rect[];

	private instance: RectInstance;
	private rectsBuffer: BindingBuffer<RectsData>;
	private renderPassResource: RenderPassResource;

	constructor(device: WebGPUDevice, props: RectRendererProps) {
		if (props.rects.length === 0)
			throw new Error("RectRenderer needs at least one rect");

		this.rects = props.rects;

		this.instance = struct({
			modelMatrix: matrices.mat4x4f(),
			size: gpu.vec2f(),
			strokeWidth: gpu.f32(),
			radii: gpu.vec4f(),
			fill: gpu.vec4f(),
			stroke: gpu.vec4f(),
		});

		this.rectsBuffer = device.createBindingBuffer({
			label: "rects",
			usage: "storage",
			data: gpu.array(this.instance, this.rects.length),
		});

		this.renderPassResource = new RenderPassResource(device, {
			label: "rects",
			shader: { source: shaderCode },
			blend: PREMULTIPLIED_ALPHA_BLEND,
			geometry: new Geometry({
				label: "rect",
				topology: "triangle-strip",
				vertexCount: 4,
				instanceCount: this.rects.length,
				vertexArrays: [
					{
						label: "corners",
						stepMode: "vertex",
						attr: {
							corner: gpu.vAttrf32(
								new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]),
								2,
							),
						},
					},
				],
			}),
			externalBindGroups: [props.cameraBindGroup],
			bindGroups: [
				{
					label: "rects",
					entries: [
						{
							label: "rects",
							buffer: this.rectsBuffer,
							visibility: GPUShaderStage.VERTEX,
						},
					],
				},
			],
		});
	}

	update() {
		for (const [index, rect] of this.rects.entries()) {
			this.instance.set({
				modelMatrix: rect.updateModelMatrix(),
				size: [rect.width, rect.height],
				strokeWidth: rect.stroke ? Math.max(0, rect.strokeWidth) : 0,
				radii: getRadii(rect),
				fill: toPaint(rect.fill, rect.opacity),
				stroke: toPaint(rect.stroke, rect.opacity),
			});

			this.rectsBuffer.set({ index, value: this.instance });
		}
	}

	runPass(renderPass: GPURenderPassEncoder) {
		this.renderPassResource.runPass(renderPass);
	}
}

function getRadii(rect: Rect): Vec4 {
	const width = Math.abs(rect.width);
	const height = Math.abs(rect.height);
	const { borderRadius } = rect;

	const [topLeft, topRight, bottomRight, bottomLeft] = (
		typeof borderRadius === "number"
			? [borderRadius, borderRadius, borderRadius, borderRadius]
			: borderRadius
	).map((radius) => Math.max(0, radius));

	const scale = Math.min(
		1,
		width / (topLeft + topRight),
		width / (bottomLeft + bottomRight),
		height / (topLeft + bottomLeft),
		height / (topRight + bottomRight),
	);

	return [
		topLeft * scale,
		topRight * scale,
		bottomRight * scale,
		bottomLeft * scale,
	];
}

function toPaint(color: Color | null, opacity: number): Vec4 {
	if (!color) return [0, 0, 0, 0];

	const { r, g, b, a } = color;
	return [r, g, b, a * opacity];
}
