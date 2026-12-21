import { gpu } from "../../core/host-array/array-factories";
import { Geometry } from "./geometry";

export interface TriangleGeometryProps {
	indexed: boolean;
}

export class TriangleGeometry extends Geometry {
	constructor(props: TriangleGeometryProps) {
		super({
			label: "triangle",
			vertexCount: 3,
			vertexArrays: [
				{
					label: "vertices",
					stepMode: "vertex",
					attr: {
						position: gpu.vAttrf32(new Float32Array([-1, -1, 0, 1, 1, -1]), 2),
						color: gpu.vAttrf32(
							new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1]),
							3,
						),
					},
				},
			],
			indexArray: props.indexed
				? gpu.indexArr(new Uint16Array([2, 1, 0]))
				: undefined,
		});
	}
}
