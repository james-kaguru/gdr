import { HostArray, type WebGPUTypedArray } from "../host-array";

export type BufferAlignment = 4 | 8 | 16;

export interface BaseAlignedArrayProps {
	arr: WebGPUTypedArray;
	alignment: BufferAlignment;
}

// TODO: memory design. Every aligned array owns its own ArrayBuffer, so nesting
// one inside a struct or array copies its data:
// - Updating a field directly (color.set(...)) never reaches the struct.
//   For now, only update through the struct.
// - AlignedArray.set needs a temporary element instead of a plain value.
// - Struct fields are stored twice, and setField writes each value twice.
// Suggested fix: add writeTo(target, byteOffset, value) here, so structs and
// arrays write straight into their own buffer and set becomes
// writeTo(this.arrayBuffer, 0, value).
// Alternative: make fields views into the struct's buffer, but then a field can
// only belong to one struct, and HostArray needs a byteOffset.
export abstract class BaseAlignedArray<
	TSetArgs = unknown,
> extends HostArray<TSetArgs> {
	readonly alignment: BufferAlignment;

	constructor(props: BaseAlignedArrayProps) {
		super({ arr: props.arr });
		this.alignment = props.alignment;
	}
}
