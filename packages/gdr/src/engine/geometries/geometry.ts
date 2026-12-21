import type { IndexArray } from "../../core/host-array";
import type { VertexBuffersProps } from "../../core/webgpu-buffer";

export type VertexArrays = VertexBuffersProps["data"];

export interface GeometryProps {
	label: string;
	vertexCount: number;
	instanceCount?: number;
	topology?: GPUPrimitiveTopology;

	vertexArrays: VertexArrays;
	indexArray?: IndexArray;
}

export class Geometry {
	label: string;
	vertexCount: number;
	instanceCount?: number;
	topology: GPUPrimitiveTopology;

	vertexArrays: VertexArrays;
	indexArray?: IndexArray;

	constructor(props: GeometryProps) {
		this.label = props.label;
		this.vertexCount = props.vertexCount;
		this.instanceCount = props.instanceCount;

		this.topology = props.topology ?? "triangle-list";

		this.vertexArrays = props.vertexArrays;
		this.indexArray = props.indexArray;
	}
}
