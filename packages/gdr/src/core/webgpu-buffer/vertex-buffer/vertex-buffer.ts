import { RawArray } from "../../host-array/raw-array";
import { JsBuffer } from "../../util";
import type { WebGPUDevice } from "../../webgpu-device";
import { WebGPUBuffer } from "../webgpu-buffer";
import type { VertexAttributeWithArrangment, VertexBufferProps } from "./types";

// TODO: support updating vertices after creation.
// The attributes are copied into one interleaved array, so changing an attribute
// never reaches this buffer. Possible implementation:
// - Add an InterleavedArray host array in host-array/vertex-array that owns the
//   interleaved bytes. Move arrangeVertexAttributes and buildVertexBufferData there.
// - Give it set({ position, color }), where every attribute is optional, and copy
//   only those attributes to their offset in each vertex.
// - Pass it to super() in place of the RawArray below.
export class VertexBuffer extends WebGPUBuffer<RawArray> {
	nextShaderLocation: number;
	bufferLayout: GPUVertexBufferLayout;

	constructor(device: WebGPUDevice, props: VertexBufferProps) {
		const { nextShaderLocation, vertexAttributeArrangments, bufferLayout } =
			arrangeVertexAttributes({
				...props,
			});

		const vertexBufferData = buildVertexBufferData({
			step:
				props.stepMode === "vertex" ? props.vertexCount : props.instanceCount,
			arrayStride: bufferLayout.arrayStride,
			vertexAttributes: vertexAttributeArrangments,
		});

		super(device, {
			data: new RawArray({ arr: vertexBufferData }),
			usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
			label: props.label,
		});

		this.nextShaderLocation = nextShaderLocation;
		this.bufferLayout = bufferLayout;
	}
}

function arrangeVertexAttributes({
	instanceCount,
	startingShaderLocation,
	attr,
	stepMode,
	vertexCount,
}: VertexBufferProps) {
	let shaderLocationOffset = 0;

	let arrayStride = 0;

	const vertexAttributeArrangments: VertexAttributeWithArrangment[] = [];

	for (const attributeLabel in attr) {
		const attribute = attr[attributeLabel];

		if (stepMode === "vertex" && attribute.count !== vertexCount)
			throw new Error(
				`attribute ${attributeLabel} has invalid vertexCount of ${attribute.count} instead of ${vertexCount}`,
			);

		if (stepMode === "instance" && attribute.count !== instanceCount) {
			throw new Error(
				`attribute ${attributeLabel} has invalid instanceCount of ${attribute.count} instead of ${instanceCount}`,
			);
		}

		vertexAttributeArrangments.push({
			offset: arrayStride,
			shaderLocation: startingShaderLocation + shaderLocationOffset,
			attr: attribute,
		});

		arrayStride += attribute.size * attribute.bytesPerElement;
		shaderLocationOffset++;
	}

	const gpuVertexAttributes: GPUVertexAttribute[] =
		vertexAttributeArrangments.map((v) => ({
			format: v.attr.format,
			offset: v.offset,
			shaderLocation: v.shaderLocation,
		}));

	const bufferLayout: GPUVertexBufferLayout = {
		arrayStride,
		attributes: gpuVertexAttributes,
		stepMode,
	};

	return {
		vertexAttributeArrangments,
		bufferLayout,
		nextShaderLocation: startingShaderLocation + shaderLocationOffset,
	};
}

interface BuildVertexBufferDataProps {
	step: number;
	arrayStride: number;
	vertexAttributes: VertexAttributeWithArrangment[];
}

function buildVertexBufferData({
	step,
	arrayStride,
	vertexAttributes,
}: BuildVertexBufferDataProps) {
	const vertexArrBuffer = new ArrayBuffer(arrayStride * step);

	for (const { attr: attribute, offset } of vertexAttributes) {
		for (let j = 0; j < step; j++) {
			const byteLength = attribute.size * attribute.bytesPerElement;

			const srcByteOffset = j * byteLength;
			const dstByteOffset = j * arrayStride + offset;

			JsBuffer.copy(attribute.arrayBuffer, vertexArrBuffer, {
				byteLength,
				srcByteOffset,
				dstByteOffset,
			});
		}
	}

	return vertexArrBuffer;
}
