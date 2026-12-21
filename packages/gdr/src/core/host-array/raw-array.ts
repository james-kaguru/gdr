import { JsBuffer } from "../util";
import { HostArray, type WebGPUTypedArray } from "./host-array";

export type RawArrayValue = WebGPUTypedArray | ArrayBufferLike;

// Plain bytes with no layout rules, for data that is already laid out.
export class RawArray extends HostArray<RawArrayValue> {
	set(value: RawArrayValue) {
		if (value.byteLength !== this.arrayBuffer.byteLength)
			throw new Error(
				`expected ${this.arrayBuffer.byteLength} bytes but got ${value.byteLength}`,
			);

		JsBuffer.copy(value, this.arrayBuffer);
	}
}
