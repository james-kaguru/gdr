import { type Path, Shape, type Vector2 } from "three";
import { gpu } from "../../core/host-array/array-factories";
import { Geometry } from "./geometry";
import { getPathPoints, isPathClosed } from "./path-points";

const MAX_FAN_ANGLE = Math.PI / 16;
const CAP_FAN_SEGMENTS = 16;

const LINE_VERTEX = {
	segmentEnd: 0,
	segmentStart: 1,
	fanCenter: 2,
	join: 3,
	cap: 4,
} as const;

export interface LineGeometryProps {
	label: string;
	path: Path;
	divisions?: number;
}

export class LineGeometry extends Geometry {
	constructor({ label, path, divisions }: LineGeometryProps) {
		const { positions, previous, next, kinds, values, indices } =
			new LineBuilder(path, divisions);

		super({
			label,
			vertexCount: kinds.length,
			vertexArrays: [
				{
					label: "vertices",
					stepMode: "vertex",
					attr: {
						position: gpu.vAttrf32(new Float32Array(positions), 2),
						previous: gpu.vAttrf32(new Float32Array(previous), 2),
						next: gpu.vAttrf32(new Float32Array(next), 2),
						kind: gpu.vAttru32(new Uint32Array(kinds), 1),
						value: gpu.vAttrf32(new Float32Array(values), 1),
					},
				},
			],
			indexArray: gpu.indexArr(new Uint32Array(indices)),
		});
	}
}

interface Corner {
	previous: Vector2;
	position: Vector2;
	next: Vector2;
}

class LineBuilder {
	readonly positions: number[] = [];
	readonly previous: number[] = [];
	readonly next: number[] = [];
	readonly kinds: number[] = [];
	readonly values: number[] = [];
	readonly indices: number[] = [];

	constructor(path: Path, divisions?: number) {
		const contours = path instanceof Shape ? [path, ...path.holes] : [path];

		for (const contour of contours) {
			const points = getPathPoints(contour, divisions);
			const closed = points.length > 2 && isPathClosed(contour);

			if (points.length > 1) this.addContour(points, closed);
		}
	}

	private addContour(points: Vector2[], closed: boolean) {
		const count = points.length;

		const corners = points.map((position, index): Corner => {
			const before = points[(index + count - 1) % count];
			const after = points[(index + 1) % count];

			if (closed) return { previous: before, position, next: after };
			if (index === 0) return { previous: after, position, next: after };
			if (index === count - 1)
				return { previous: before, position, next: before };
			return { previous: before, position, next: after };
		});

		for (const [index, corner] of corners.entries()) {
			const isEnd = !closed && (index === 0 || index === count - 1);

			if (isEnd) this.addFan(corner, LINE_VERTEX.cap, CAP_FAN_SEGMENTS);
			else this.addFan(corner, LINE_VERTEX.join, getJoinSegments(corner));

			if (closed || index < count - 1)
				this.addSegment(corner, corners[(index + 1) % count]);
		}
	}

	private addSegment(start: Corner, end: Corner) {
		const startLeft = this.addVertex(start, LINE_VERTEX.segmentStart, 1);
		const startRight = this.addVertex(start, LINE_VERTEX.segmentStart, -1);
		const endLeft = this.addVertex(end, LINE_VERTEX.segmentEnd, 1);
		const endRight = this.addVertex(end, LINE_VERTEX.segmentEnd, -1);

		this.indices.push(startLeft, startRight, endLeft);
		this.indices.push(endLeft, startRight, endRight);
	}

	private addFan(corner: Corner, kind: number, segments: number) {
		const center = this.addVertex(corner, LINE_VERTEX.fanCenter, 0);
		let last = this.addVertex(corner, kind, 0);

		for (let segment = 1; segment <= segments; segment++) {
			const vertex = this.addVertex(corner, kind, segment / segments);

			this.indices.push(center, last, vertex);
			last = vertex;
		}
	}

	private addVertex(corner: Corner, kind: number, value: number) {
		this.positions.push(corner.position.x, corner.position.y);
		this.previous.push(corner.previous.x, corner.previous.y);
		this.next.push(corner.next.x, corner.next.y);
		this.kinds.push(kind);
		this.values.push(value);

		return this.kinds.length - 1;
	}
}

function getJoinSegments({ previous, position, next }: Corner) {
	const incoming = position.clone().sub(previous);
	const outgoing = next.clone().sub(position);
	const turn = Math.abs(
		Math.atan2(incoming.cross(outgoing), incoming.dot(outgoing)),
	);

	return Math.max(1, Math.ceil(turn / MAX_FAN_ANGLE / 2)) * 2;
}
