import { JsBuffer } from "../../util/js-buffer";
import { BaseAlignedArray } from "./base-aligned-array";
import { type AlignedScalar, scalars } from "./scalar";
import type { AlignedStruct } from "./struct";
import type { AlignedVec, Vec2, Vec3, Vec4 } from "./vectors";

export type AlignedArrayElement =
	| AlignedScalar<any>
	| AlignedVec<any>
	| AlignedStruct<any>;

export interface AlignedArrayProps<TArrayType extends AlignedArrayElement> {
	value: TArrayType;
}

interface AlignedArrayUpdate<TArrayType extends AlignedArrayElement> {
	value: TArrayType;
	index: number;
}

// TODO: typesafe index
export class AlignedArray<
	TArrayType extends AlignedArrayElement,
> extends BaseAlignedArray<AlignedArrayUpdate<TArrayType>> {
	readonly bytesPerElement: number;
	readonly elementByteStride: number;
	readonly length: number;

	constructor(value: TArrayType, length: number, stride?: number) {
		const bytePerElement = value.arrayBuffer.byteLength;
		// WGSL: array stride = element size rounded up to its alignment (vec3f: 12 -> 16).
		const elementByteStride =
			stride ?? Math.ceil(bytePerElement / value.alignment) * value.alignment;

		const totalBytelength = elementByteStride * length;

		super({
			alignment: value.alignment,
			arr: new Uint8Array(totalBytelength),
		});

		this.elementByteStride = elementByteStride;
		this.bytesPerElement = bytePerElement;
		this.length = length;
	}

	set({ index, value }: AlignedArrayUpdate<TArrayType>) {
		if (index < 0 || index >= this.length)
			throw new Error(`In accessbile index`);

		JsBuffer.copy(value.arrayBuffer, this.arrayBuffer, {
			dstByteOffset: index * this.elementByteStride,
			byteLength: this.bytesPerElement,
		});
	}
}

export function array<TArrayType extends AlignedArrayElement>(
	value: TArrayType,
	length: number,
	stride?: number,
) {
	return new AlignedArray(value, length, stride);
}
