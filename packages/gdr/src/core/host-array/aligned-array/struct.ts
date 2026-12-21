import { JsBuffer } from "../../util/js-buffer";
import { BaseAlignedArray, type BufferAlignment } from "./base-aligned-array";
import type { AlignedMatrix } from "./matrix";
import { type AlignedScalar, scalars } from "./scalar";
import type { AlignedVec, Vec2, Vec3, Vec4 } from "./vectors";

type AlignedStructField =
	| AlignedScalar<any>
	| AlignedVec<any>
	| AlignedMatrix<any, any>
	| AlignedStruct<any>;

type StructValue<T> =
	T extends AlignedScalar<any>
		? number
		: T extends AlignedVec<infer TVec>
			? TVec
			: T extends AlignedMatrix<any, any>
				? Float32Array
				: T extends AlignedStruct<infer TNested>
					? UpdateStruct<TNested>
					: never;

export type UpdateStruct<TStruct> = Partial<{
	[TKey in keyof TStruct]: StructValue<TStruct[TKey]>;
}>;

interface StructMapDetails {
	offset: number;
	byteLength: number;
}

// TODO:
// - Each field is stored twice: its own arrayBuffer plus the struct's copy.
//   setField updates the field, then copies its bytes in. Use views into the
//   struct's single buffer instead.
// - The layout follows storage-buffer rules. In a uniform buffer a nested
//   struct needs an offset aligned to roundUp(16, alignment), which is not
//   handled yet.
// - Remove the unused imports (scalars, Vec2, Vec3, Vec4).
export class AlignedStruct<
	TStruct extends Record<string, AlignedStructField>,
> extends BaseAlignedArray<UpdateStruct<TStruct>> {
	structMap: Map<keyof TStruct, StructMapDetails>;

	//TODO: remove internal field and opt to have get aligned buffer static method perhaps we can use array views to ensure low memory footprint
	private readonly fields: TStruct;

	constructor(props: TStruct) {
		const { structMap, arr, alignment } = buildStructMap(props);

		super({
			alignment,
			arr,
		});

		this.structMap = structMap;
		this.fields = props;
	}

	private setField<TKey extends keyof TStruct>(
		field: TKey,
		value: UpdateStruct<TStruct>[TKey],
	) {
		const fieldDetails = this.structMap.get(field);

		if (fieldDetails === undefined) {
			throw new Error(`Field not found: ${String(field)}`);
		}

		const bufferField = this.fields[field];

		// Update the original field buffer using its own set method.
		bufferField.set(value as never);

		// Copy the updated field's bytes into the struct buffer.
		JsBuffer.copy(bufferField.arrayBuffer, this.arrayBuffer, {
			byteLength: fieldDetails.byteLength,
			dstByteOffset: fieldDetails.offset,
		});
	}

	set(fields: UpdateStruct<TStruct>) {
		for (const [field, value] of Object.entries(fields)) {
			this.setField(
				field as keyof TStruct,
				value as UpdateStruct<TStruct>[keyof TStruct],
			);
		}
	}
}

function buildStructMap<TStruct extends Record<string, AlignedStructField>>(
	struct: TStruct,
) {
	let byteOffset = 0;
	let maxAlignment: BufferAlignment = 4;

	const structMap = new Map<keyof TStruct, StructMapDetails>();

	for (const entry of Object.entries(struct)) {
		const fieldName = entry[0] as keyof TStruct;
		const field = entry[1] as AlignedStructField;

		const offset = Math.ceil(byteOffset / field.alignment) * field.alignment;
		structMap.set(fieldName, {
			offset,
			byteLength: field.arrayBuffer.byteLength,
		});

		byteOffset = offset + field.arrayBuffer.byteLength;
		maxAlignment = Math.max(maxAlignment, field.alignment) as BufferAlignment;
	}

	byteOffset = Math.ceil(byteOffset / maxAlignment) * maxAlignment;

	const arr = new Uint8Array(byteOffset);

	for (const [fieldName, field] of Object.entries(struct)) {
		const details = structMap.get(fieldName as keyof TStruct);

		if (!details) continue;

		JsBuffer.copy(field.arrayBuffer, arr, {
			srcByteOffset: 0,
			dstByteOffset: details.offset,
			byteLength: details.byteLength,
		});
	}

	return { structMap, arr, alignment: maxAlignment };
}

export function struct<TStruct extends Record<string, AlignedStructField>>(
	fields: TStruct,
): AlignedStruct<TStruct> {
	return new AlignedStruct(fields);
}
