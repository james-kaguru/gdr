import type { Path, Vector2 } from "three";

const MIN_DISTANCE = 1e-6;

export function getPathPoints(path: Path, divisions?: number): Vector2[] {
	const points: Vector2[] = [];

	for (const point of path.getPoints(divisions)) {
		const previous = points.at(-1);

		if (!previous || previous.distanceTo(point) > MIN_DISTANCE)
			points.push(point);
	}

	while (
		points.length > 1 &&
		points[0].distanceTo(points[points.length - 1]) <= MIN_DISTANCE
	)
		points.pop();

	return points;
}
