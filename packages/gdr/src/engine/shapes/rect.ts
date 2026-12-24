import { Path } from "three";
import { Color, type ColorRepresentation } from "../color";
import { Shape2D, type Shape2DProps } from "./shape-2d";

export type BorderRadius =
	| number
	| [
			topLeft: number,
			topRight: number,
			bottomRight: number,
			bottomLeft: number,
	  ];

export interface RectProps extends Shape2DProps {
	width: number;
	height: number;
	borderRadius?: BorderRadius;
	fill?: ColorRepresentation | null;
}

export class Rect extends Shape2D {
	width: number;
	height: number;
	borderRadius: BorderRadius;
	fill: Color | null;

	constructor(props: RectProps) {
		super(props);

		this.width = props.width;
		this.height = props.height;
		this.borderRadius = props.borderRadius ?? 0;
		this.fill =
			props.fill === undefined
				? new Color()
				: props.fill === null
					? null
					: new Color(props.fill);
	}

	getPath() {
		const left = Math.min(0, this.width);
		const right = Math.max(0, this.width);
		const bottom = Math.min(0, this.height);
		const top = Math.max(0, this.height);
		const [tl, tr, br, bl] = this.getCornerRadii();

		const path = new Path();

		path.moveTo(left + bl, bottom);
		path.lineTo(right - br, bottom);
		path.absarc(right - br, bottom + br, br, -Math.PI / 2, 0);
		path.lineTo(right, top - tr);
		path.absarc(right - tr, top - tr, tr, 0, Math.PI / 2);
		path.lineTo(left + tl, top);
		path.absarc(left + tl, top - tl, tl, Math.PI / 2, Math.PI);
		path.lineTo(left, bottom + bl);
		path.absarc(left + bl, bottom + bl, bl, Math.PI, Math.PI * 1.5);
		path.closePath();

		return path;
	}

	private getCornerRadii() {
		const width = Math.abs(this.width);
		const height = Math.abs(this.height);
		const { borderRadius } = this;

		if (width === 0 || height === 0) return [0, 0, 0, 0];

		const [tl, tr, br, bl] = (
			typeof borderRadius === "number"
				? [borderRadius, borderRadius, borderRadius, borderRadius]
				: borderRadius
		).map((radius) => Math.max(0, radius));

		const scale = Math.min(
			1,
			width / (tl + tr),
			width / (bl + br),
			height / (tl + bl),
			height / (tr + br),
		);

		return [tl * scale, tr * scale, br * scale, bl * scale];
	}
}
