import { type Path, Shape } from "three";
import { gpu } from "../../core/host-array/array-factories";
import { Geometry } from "./geometry";
import { getPathPoints, isPathClosed } from "./path-points";

export interface LineGeometryProps {
	label: string;
	path: Path;
	divisions?: number;
}

export class LineGeometry extends Geometry {
	constructor({ label, path, divisions }: LineGeometryProps) {
		const { positions, previous, next, sides, indices } = buildLine(
			path,
			divisions,
		);

		super({
			label,
			vertexCount: sides.length,
			vertexArrays: [
				{
					label: "vertices",
					stepMode: "vertex",
					attr: {
						position: gpu.vAttrf32(new Float32Array(positions), 2),
						previous: gpu.vAttrf32(new Float32Array(previous), 2),
						next: gpu.vAttrf32(new Float32Array(next), 2),
						side: gpu.vAttrf32(new Float32Array(sides), 1),
					},
				},
			],
			indexArray: gpu.indexArr(new Uint32Array(indices)),
		});
	}
}

function buildLine(path: Path, divisions?: number) {
	const positions: number[] = [];
	const previous: number[] = [];
	const next: number[] = [];
	const sides: number[] = [];
	const indices: number[] = [];

	const contours = path instanceof Shape ? [path, ...path.holes] : [path];

	for (const contour of contours) {
		const points = getPathPoints(contour, divisions);
		const count = points.length;
		if (count < 2) continue;

		const closed = count > 2 && isPathClosed(contour);
		const firstVertex = sides.length;

		for (const [index, point] of points.entries()) {
			const before = closed
				? points[(index + count - 1) % count]
				: points[Math.max(index - 1, 0)];
			const after = closed
				? points[(index + 1) % count]
				: points[Math.min(index + 1, count - 1)];

			for (const side of [1, -1]) {
				positions.push(point.x, point.y);
				previous.push(before.x, before.y);
				next.push(after.x, after.y);
				sides.push(side);
			}
		}

		const segmentCount = closed ? count : count - 1;

		for (let segment = 0; segment < segmentCount; segment++) {
			const start = firstVertex + segment * 2;
			const end = firstVertex + ((segment + 1) % count) * 2;

			indices.push(start, start + 1, end, end, start + 1, end + 1);
		}
	}

	return { positions, previous, next, sides, indices };
}
