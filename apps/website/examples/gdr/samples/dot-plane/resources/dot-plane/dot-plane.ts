import {
	type AlignedMatrix,
	type AlignedScalar,
	type AlignedStruct,
	type AlignedVec,
	type BindingBuffer,
	ComputePassResource,
	Geometry,
	gpu,
	matrices,
	Node3D,
	RenderPassResource,
	struct,
	type Vec3,
	type WebGPUBindGroup,
	type WebGPUDevice,
} from "gdr";
import { createDots, DOT_COUNT, type DotsData } from "./create-dots";
import shaderCode from "./dot-plane.wesl?static";
import waveShaderCode from "./dot-wave.wesl?static";

const WORKGROUP_SIZE = 64;

type WaveData = AlignedStruct<{
	time: AlignedScalar<Float32Array<ArrayBuffer>>;
}>;

type ObjectData = AlignedStruct<{
	modelMatrix: AlignedMatrix<4, 4>;
	color: AlignedVec<Vec3>;
}>;

interface DotPlaneProps {
	frameBindGroup: WebGPUBindGroup;
	color: Vec3;
	// How wide the plane is, in world units.
	width: number;
	// How wide a dot is, in world units.
	dotSize: number;
}

export class DotPlane extends Node3D {
	color: Vec3;
	waveBuffer: BindingBuffer<WaveData>;
	objectBuffer: BindingBuffer<ObjectData>;
	// Written by the compute pass, then read by the render pass.
	dotsBuffer: BindingBuffer<DotsData>;

	computePassResource: ComputePassResource;
	renderPassResource: RenderPassResource;

	constructor(device: WebGPUDevice, props: DotPlaneProps) {
		super();

		this.color = props.color;

		this.waveBuffer = device.createBindingBuffer({
			label: "dot plane wave",
			usage: "uniform",
			data: struct({ time: gpu.f32() }),
		});

		this.objectBuffer = device.createBindingBuffer({
			label: "dot plane object",
			usage: "uniform",
			data: struct({ modelMatrix: matrices.mat4x4f(), color: gpu.vec3f() }),
		});

		this.dotsBuffer = device.createBindingBuffer({
			label: "dot plane dots",
			usage: "storage",
			data: createDots(props.width),
		});

		this.computePassResource = new ComputePassResource(device, {
			label: "dot plane wave",
			shader: { source: waveShaderCode, overrides: { WORKGROUP_SIZE } },
			workgroups: [Math.ceil(DOT_COUNT / WORKGROUP_SIZE)],
			bindGroups: [
				{
					label: "wave",
					entries: [
						{
							label: "wave",
							buffer: this.waveBuffer,
							visibility: GPUShaderStage.COMPUTE,
						},
						{
							label: "dots",
							buffer: this.dotsBuffer,
							visibility: GPUShaderStage.COMPUTE,
							type: "storage",
						},
					],
				},
			],
		});

		this.renderPassResource = new RenderPassResource(device, {
			label: "dot plane",
			shader: { source: shaderCode, overrides: { SIZE: props.dotSize } },
			// One square per dot. The shader makes it round and moves it to its place.
			geometry: new Geometry({
				label: "dot",
				topology: "triangle-strip",
				vertexCount: 4,
				instanceCount: DOT_COUNT,
				vertexArrays: [
					{
						label: "corners",
						stepMode: "vertex",
						attr: {
							corner: gpu.vAttrf32(
								new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]),
								2,
							),
						},
					},
				],
			}),
			externalBindGroups: [props.frameBindGroup],
			bindGroups: [
				{
					label: "object",
					entries: [
						{
							label: "object",
							buffer: this.objectBuffer,
							visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
						},
						{
							label: "dots",
							buffer: this.dotsBuffer,
							visibility: GPUShaderStage.VERTEX,
						},
					],
				},
			],
		});
	}

	update(elapsed: number) {
		this.waveBuffer.set({ time: elapsed });
		this.objectBuffer.set({
			modelMatrix: this.updateModelMatrix(),
			color: this.color,
		});
	}

	// Has to run before the render pass, which draws the dots where this puts them.
	runComputePass(computePass: GPUComputePassEncoder) {
		this.computePassResource.runPass(computePass);
	}

	runPass(renderPass: GPURenderPassEncoder) {
		this.renderPassResource.runPass(renderPass);
	}
}
