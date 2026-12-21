import type { WebGPUDevice } from "../../webgpu-device";
import type { CreateVertexBufferInput } from "./types";
import { VertexBuffer } from "./vertex-buffer";

// TODO : seperate vertex stepmode attributes from instanced attributes
export interface VertexBuffersProps {
	// Goes in front of each buffer's own label, e.g. "bow tie" + "vertices".
	label: string;
	data: CreateVertexBufferInput[];
	vertexCount: number;
	instanceCount?: number;
}

export class VertexBuffers {
	readonly vertexCount: number;
	readonly instanceCount: number;

	// The position in the array is the vertex buffer slot.
	readonly buffers: VertexBuffer[] = [];

	constructor(
		device: WebGPUDevice,
		{ label, data, vertexCount, instanceCount = 1 }: VertexBuffersProps,
	) {
		this.vertexCount = vertexCount;
		this.instanceCount = instanceCount;

		// Locations continue from one buffer to the next.
		let shaderLocation = 0;

		for (const input of data) {
			const vertexBuffer = new VertexBuffer(device, {
				...input,
				label: `${label} ${input.label}`,
				vertexCount,
				instanceCount,
				startingShaderLocation: shaderLocation,
			});

			this.buffers.push(vertexBuffer);
			shaderLocation = vertexBuffer.nextShaderLocation;
		}
	}

	// For creating the pipeline, in the same order as `bindTo`.
	get layouts(): GPUVertexBufferLayout[] {
		return this.buffers.map(({ bufferLayout }) => bufferLayout);
	}

	bindTo(pass: GPURenderCommandsMixin) {
		for (const [slot, { gpuBuffer }] of this.buffers.entries())
			pass.setVertexBuffer(slot, gpuBuffer);
	}
}
