import { type Path, Shape, ShapeUtils } from "three";
import { gpu } from "../../core/host-array/array-factories";
import { Geometry } from "./geometry";
import { getPathPoints } from "./path-points";

export interface FillGeometryProps {
	label: string;
	path: Path;
	divisions?: number;
}

export class FillGeometry extends Geometry {
	constructor({ label, path, divisions }: FillGeometryProps) {
		const { positions, indices } = triangulate(path, divisions);

		super({
			label,
			vertexCount: positions.length / 2,
			vertexArrays: [
				{
					label: "vertices",
					stepMode: "vertex",
					attr: { position: gpu.vAttrf32(new Float32Array(positions), 2) },
				},
			],
			indexArray: gpu.indexArr(new Uint32Array(indices)),
		});
	}
}

function triangulate(path: Path, divisions?: number) {
	const outline = getPathPoints(path, divisions);
	const holes =
		path instanceof Shape
			? path.holes.map((hole) => getPathPoints(hole, divisions))
			: [];

	return {
		positions: [outline, ...holes].flat().flatMap(({ x, y }) => [x, y]),
		indices: ShapeUtils.triangulateShape(outline, holes).flat(),
	};
}
