// todo add float 16 array
export type WebGPUTypedArray =
	| Int8Array
	| Uint8Array
	| Int16Array
	| Uint16Array
	| Int32Array
	| Uint32Array
	| Float32Array;

type HostArrayProps = {
	arr: WebGPUTypedArray | ArrayBufferLike;
};

// The type a host array's `set` takes, e.g. AlignedScalar -> number,
// AlignedVec<Vec3> -> Vec3, AlignedStruct -> UpdateStruct<...>.
export type HostArrayValue<TData> =
	TData extends HostArray<infer TValue> ? TValue : never;

export abstract class HostArray<TValue = unknown> {
	readonly arrayBuffer: ArrayBufferLike;

	constructor(props: HostArrayProps) {
		this.arrayBuffer = ArrayBuffer.isView(props.arr)
			? props.arr.buffer.slice(
					props.arr.byteOffset,
					props.arr.byteOffset + props.arr.byteLength,
				)
			: props.arr;
	}

	// Changes the CPU data only, nothing is uploaded to the GPU.
	abstract set(value: TValue): void;
}
