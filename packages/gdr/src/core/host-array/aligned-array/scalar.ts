import { JsBuffer } from "../../util";
import type { WebGPUTypedArray } from "../host-array";
import { BaseAlignedArray } from "./base-aligned-array";

type ScalarTypedArray = Extract<
	WebGPUTypedArray,
	Int32Array | Uint32Array | Float32Array
>;

export type AlignedScalarProps<TArray extends ScalarTypedArray> = {
	value: TArray;
};

export class AlignedScalar<
	TArray extends ScalarTypedArray,
> extends BaseAlignedArray<number> {
	private readonly arrayType: TArray;

	constructor(props: AlignedScalarProps<TArray>) {
		super({
			arr: props.value,
			alignment: 4,
		});

		this.arrayType = props.value;
	}

	set(value: number) {
		this.arrayType[0] = value;
		JsBuffer.copy(this.arrayType, this.arrayBuffer, {
			byteLength: this.arrayType.byteLength,
		});
	}
}

export const scalars = {
	f32: () =>
		new AlignedScalar({
			value: new Float32Array(1),
		}),

	u32: () =>
		new AlignedScalar({
			value: new Uint32Array(1),
		}),

	i32: () =>
		new AlignedScalar({
			value: new Int32Array(1),
		}),
};
