import { BaseAlignedArray, type BufferAlignment } from "./base-aligned-array";

type MatrixDimensions = 2 | 3 | 4;

export interface AlignedMatrixProps<
	TVecCount extends MatrixDimensions,
	TPrimitiveCount extends MatrixDimensions,
> {
	primitiveCount: TPrimitiveCount;
	vecCount: TVecCount;
}

export class AlignedMatrix<
	TVecCount extends MatrixDimensions,
	TPrimitiveCount extends MatrixDimensions,
> extends BaseAlignedArray<Float32Array> {
	declare readonly shape: {
		vecCount: TVecCount;
		primitiveCount: TPrimitiveCount;
	};

	readonly primitiveCount: TPrimitiveCount;
	readonly vecCount: TVecCount;
	readonly columnStride: number;

	constructor(props: AlignedMatrixProps<TVecCount, TPrimitiveCount>) {
		const { columnStride, alignment } = getAlignmentDetails(props);

		const byteLength = props.vecCount * columnStride;

		super({
			arr: new Float32Array(byteLength / 4),
			alignment,
		});

		this.primitiveCount = props.primitiveCount;
		this.vecCount = props.vecCount;
		this.columnStride = columnStride;
	}

	// TODO: this compares the input to the padded storage size, so padded
	// matrices throw: mat3x3f stores 48 bytes but takes 9 floats (36 bytes).
	// Compare against vecCount * primitiveCount * 4 instead.
	set(value: Float32Array): void {
		if (value.byteLength !== this.arrayBuffer.byteLength)
			throw new Error(`Invalid buffer length`);
		const view = new Float32Array(this.arrayBuffer);

		for (let column = 0; column < this.vecCount; column++) {
			for (let row = 0; row < this.primitiveCount; row++) {
				const srcIndex = column * this.primitiveCount + row;
				const dstIndex = (column * this.columnStride) / 4 + row;

				view[dstIndex] = value[srcIndex] ?? 0;
			}
		}
	}
}

export const matrices = {
	mat2x2f: () => new AlignedMatrix<2, 2>({ vecCount: 2, primitiveCount: 2 }),
	mat2x3f: () => new AlignedMatrix<2, 3>({ vecCount: 2, primitiveCount: 3 }),
	mat2x4f: () => new AlignedMatrix<2, 4>({ vecCount: 2, primitiveCount: 4 }),

	mat3x2f: () => new AlignedMatrix<3, 2>({ vecCount: 3, primitiveCount: 2 }),
	mat3x3f: () => new AlignedMatrix<3, 3>({ vecCount: 3, primitiveCount: 3 }),
	mat3x4f: () => new AlignedMatrix<3, 4>({ vecCount: 3, primitiveCount: 4 }),

	mat4x2f: () => new AlignedMatrix<4, 2>({ vecCount: 4, primitiveCount: 2 }),
	mat4x3f: () => new AlignedMatrix<4, 3>({ vecCount: 4, primitiveCount: 3 }),
	mat4x4f: () => new AlignedMatrix<4, 4>({ vecCount: 4, primitiveCount: 4 }),
};

function getAlignmentDetails<
	TVecCount extends MatrixDimensions,
	TPrimitiveCount extends MatrixDimensions,
>(props: AlignedMatrixProps<TVecCount, TPrimitiveCount>) {
	const columnStride = props.primitiveCount === 2 ? 8 : 16;
	const alignment: BufferAlignment = columnStride;

	return { columnStride, alignment };
}
