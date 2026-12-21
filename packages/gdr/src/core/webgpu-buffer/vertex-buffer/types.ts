import {
	VertexAttribute,
	VertexAttributes,
} from "../../host-array/vertex-array";

export interface CreateVertexBufferInput {
	stepMode: GPUVertexStepMode;
	attr: VertexAttributes;
	label: string;
}

export interface VertexAttributeWithArrangment {
	shaderLocation: number;
	offset: number;
	attr: VertexAttribute;
}

export type VertexBufferProps = CreateVertexBufferInput & {
	startingShaderLocation: number;
	instanceCount: number;
	vertexCount: number;
};
