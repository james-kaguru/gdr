import { HostArray, type WebGPUTypedArray } from "../host-array";

export type IndexTypedArray = Extract<
	WebGPUTypedArray,
	Uint16Array | Uint32Array
>;

export interface IndexArrayProps {
	arr: IndexTypedArray;
}

// TODO: implement set.
// - Use HostArray<IndexTypedArray> and copy with JsBuffer.copy(value, this.arrayBuffer).
// - Throw when value.length !== indexCount, the GPU buffer can't grow.
// - Throw when the type differs (Uint16Array vs Uint32Array), it has to match `format`.
export class IndexArray extends HostArray<never> {
	readonly format: GPUIndexFormat;
	readonly indexCount;

	constructor(props: IndexArrayProps) {
		super({ arr: props.arr });
		this.indexCount = props.arr.length;
		this.format = props.arr instanceof Uint16Array ? "uint16" : "uint32";
	}

	set(_value: never) {
		throw new Error("IndexArray.set is not implemented yet");
	}
}

export function indexArr(arr: IndexTypedArray) {
	return new IndexArray({ arr });
}
