import { JsBuffer } from "../../util/js-buffer";
import { BaseAlignedArray, type BufferAlignment } from "./base-aligned-array";

export type Vec2 = readonly [number, number];
export type Vec3 = readonly [number, number, number];
export type Vec4 = readonly [number, number, number, number];

export type VecTypes = Vec2 | Vec3 | Vec4;
export type VecLength<T extends VecTypes> = T["length"];

interface AlignedVecProps<TVecType extends VecTypes> {
	alignement: BufferAlignment;
	value: TVecType;
}

export class AlignedVec<
	TVecType extends VecTypes,
> extends BaseAlignedArray<TVecType> {
	length: VecLength<TVecType>;
	bytesPerElement: BufferAlignment = 4;

	constructor(props: AlignedVecProps<TVecType>) {
		super({ arr: new Float32Array(props.value), alignment: props.alignement });
		this.length = props.value.length;
	}

	set(value: TVecType) {
		JsBuffer.copy(new Float32Array(value), this.arrayBuffer);
	}
}

export const vectors = {
	vec2f: () => {
		return new AlignedVec<Vec2>({
			alignement: 8,
			value: [0, 0],
		});
	},
	vec3f: () => {
		return new AlignedVec<Vec3>({
			alignement: 16,
			value: [0, 0, 0],
		});
	},
	vec4f: () => {
		return new AlignedVec<Vec4>({
			alignement: 16,
			value: [0, 0, 0, 0],
		});
	},
};
