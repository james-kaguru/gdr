import { Path } from "three";
import type { Vec2 } from "../../core/host-array";
import { Shape2D, type Shape2DProps } from "./shape-2d";

export interface LineProps extends Shape2DProps {
	points: readonly Vec2[];
	closed?: boolean;
}

export class Line extends Shape2D {
	private _points: readonly Vec2[];
	private _closed: boolean;

	constructor({ stroke = 0x000000, ...props }: LineProps) {
		super({ ...props, stroke });

		this._points = props.points;
		this._closed = props.closed ?? false;
	}

	get points() {
		return this._points;
	}
	set points(value: readonly Vec2[]) {
		if (value === this._points) return;
		this._points = value;
		this.pathChanged();
	}

	get closed() {
		return this._closed;
	}
	set closed(value: boolean) {
		if (value === this._closed) return;
		this._closed = value;
		this.pathChanged();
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
