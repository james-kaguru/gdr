import type {
	BufferAttribute,
	BufferGeometry,
	InterleavedBufferAttribute,
} from "three";
import type { VertexAttributes } from "../../core/host-array";
import { gpu } from "../../core/host-array/array-factories";
import { Geometry } from "./geometry";

/**
 * Copies a three.js geometry. The shader locations are position, normal, uv.
 * Without normals or uvs, the ones after it move up a location.
 */
export function fromThree(
	label: string,
	geometry: BufferGeometry,
	topology?: GPUPrimitiveTopology,
): Geometry {
	const { position, normal, uv } = geometry.attributes;
	const index = geometry.index?.array;

	const attr: VertexAttributes = {
		position: gpu.vAttrf32(toFloats(position), 3),
	};
	if (normal) attr.normal = gpu.vAttrf32(toFloats(normal), 3);
	if (uv) attr.uv = gpu.vAttrf32(toFloats(uv), 2);

	return new Geometry({
		label,
		topology,
		vertexCount: position.count,
		vertexArrays: [{ label: "vertices", stepMode: "vertex", attr }],
		indexArray:
			index &&
			gpu.indexArr(
				index instanceof Uint32Array
					? new Uint32Array(index)
					: new Uint16Array(index),
			),
	});
}

// getComponent also reads interleaved and compressed attributes, which loaded
// models often have.
function toFloats(attribute: BufferAttribute | InterleavedBufferAttribute) {
	const { count, itemSize } = attribute;
	const floats = new Float32Array(count * itemSize);

	for (let i = 0; i < count; i++)
		for (let j = 0; j < itemSize; j++)
			floats[i * itemSize + j] = attribute.getComponent(i, j);

	return floats;
}
