import { HostArray, type WebGPUTypedArray } from "../host-array";

type VertexAttributeSize = 1 | 2 | 3 | 4;

export type VertexAttributeProps = {
	size: VertexAttributeSize;
	arr: WebGPUTypedArray;
};

export type VertexAttributes = Record<string, VertexAttribute>;

// TODO: implement set.
// - Use HostArray<WebGPUTypedArray> and copy with JsBuffer.copy(value, this.arrayBuffer).
// - Throw when the length or the typed array type differs, `count` and `format`
//   are worked out from them in the constructor.
// - This alone won't reach the GPU, see the TODO in vertex-buffer.ts.
export class VertexAttribute extends HostArray<never> {
	readonly format: GPUVertexFormat;
	readonly size: VertexAttributeSize;
	readonly bytesPerElement: number;
	//
	readonly count: number;

	constructor(props: VertexAttributeProps) {
		super({ arr: props.arr });

		const view = props.arr;
		const bytesPerElement = view.BYTES_PER_ELEMENT;

		if (props.arr.length % props.size !== 0)
			throw new Error(
				`length ${props.arr.length} is not a multiple of size ${props.size}`,
			);

		this.size = props.size;

		this.bytesPerElement = bytesPerElement;
		this.count = props.arr.byteLength / (bytesPerElement * this.size);
		// TODO:
		// - normalized formats (unorm8x2/x4, snorm8x2/x4, unorm16x2/x4, snorm16x2/x4)
		//   need a `normalized` flag — the array type alone can't distinguish uint8x4 from unorm8x4
		// - packed formats: unorm10-10-10-2, unorm8x4-bgra
		// - float16 formats once Float16Array is added to WebGPUTypedArray
		// - Uint8ClampedArray: in WebGPUTypedArray but unhandled by inferFormatFromView (throws)
		// - super() passes props.arr.buffer, ignoring byteOffset/byteLength of views/subarrays
		this.format = inferFormatFromView(view, props.size);
	}

	set(_value: never) {
		throw new Error("VertexAttribute.set is not implemented yet");
	}
}

// 32-bit formats allow 1–4 components; 8/16-bit formats only allow 2 or 4
// (they must pack into a 4-byte-aligned slot).
type Size32 = Extract<VertexAttributeSize, 1 | 2 | 3 | 4>;
type SizeSmall = Extract<VertexAttributeSize, 2 | 4>;

export const vertexAttributes = {
	// 32-bit
	vAttrf32: (arr: Extract<WebGPUTypedArray, Float32Array>, size: Size32) =>
		new VertexAttribute({ arr, size }),
	vAttru32: (arr: Extract<WebGPUTypedArray, Uint32Array>, size: Size32) =>
		new VertexAttribute({ arr, size }),
	vAttri32: (arr: Extract<WebGPUTypedArray, Int32Array>, size: Size32) =>
		new VertexAttribute({ arr, size }),

	// 16-bit
	vAttru16: (arr: Extract<WebGPUTypedArray, Uint16Array>, size: SizeSmall) =>
		new VertexAttribute({ arr, size }),
	vAttri16: (arr: Extract<WebGPUTypedArray, Int16Array>, size: SizeSmall) =>
		new VertexAttribute({ arr, size }),

	// 8-bit
	vAttru8: (arr: Extract<WebGPUTypedArray, Uint8Array>, size: SizeSmall) =>
		new VertexAttribute({ arr, size }),
	vAttri8: (arr: Extract<WebGPUTypedArray, Int8Array>, size: SizeSmall) =>
		new VertexAttribute({ arr, size }),
};

function inferFormatFromView(
	view: ArrayBufferView,
	size: VertexAttributeSize,
): GPUVertexFormat {
	const countSuffix = size === 1 ? "" : `x${size}`;

	if (view instanceof Float32Array) {
		if (size >= 1 && size <= 4) {
			return `float32${countSuffix}` as GPUVertexFormat;
		}
	} else if (view instanceof Uint8Array) {
		if (size === 2 || size === 4) {
			return `uint8${countSuffix}` as GPUVertexFormat;
		}
	} else if (view instanceof Int8Array) {
		if (size === 2 || size === 4) {
			return `sint8${countSuffix}` as GPUVertexFormat;
		}
	} else if (view instanceof Uint16Array) {
		if (size === 2 || size === 4) {
			return `uint16${countSuffix}` as GPUVertexFormat;
		}
	} else if (view instanceof Int16Array) {
		if (size === 2 || size === 4) {
			return `sint16${countSuffix}` as GPUVertexFormat;
		}
	} else if (view instanceof Uint32Array) {
		if (size >= 1 && size <= 4) {
			return `uint32${countSuffix}` as GPUVertexFormat;
		}
	} else if (view instanceof Int32Array) {
		if (size >= 1 && size <= 4) {
			return `sint32${countSuffix}` as GPUVertexFormat;
		}
	}

	throw new Error(
		`Unsupported GPUVertexFormat for view ${view.constructor.name} with itemSize ${size}`,
	);
}
