import { Path } from "three";
import type { Vec2 } from "../../core/host-array";
import { Shape2D, type Shape2DProps } from "./shape-2d";

export interface LineProps extends Shape2DProps {
	points: Vec2[];
	closed?: boolean;
}

export class Line extends Shape2D {
	points: Vec2[];
	closed: boolean;

	constructor({ stroke = 0x000000, ...props }: LineProps) {
		super({ ...props, stroke });

		this.points = props.points;
		this.closed = props.closed ?? false;
	}

	getPath() {
		const path = new Path();

		for (const [index, [x, y]] of this.points.entries()) {
			if (index === 0) path.moveTo(x, y);
			else path.lineTo(x, y);
		}

		if (this.closed && this.points.length > 2) path.closePath();

		return path;
	}
}
