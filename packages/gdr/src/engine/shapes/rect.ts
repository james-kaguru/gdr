import { Path } from "three";
import { type Mat4, mat4 } from "wgpu-matrix";
import { Color, type ColorRepresentation } from "../color";

export type BorderRadius =
	| number
	| [
			topLeft: number,
			topRight: number,
			bottomRight: number,
			bottomLeft: number,
	  ];

export interface RectProps {
	x?: number;
	y?: number;
	width: number;
	height: number;
	borderRadius?: BorderRadius;
	rotation?: number;
	scaleX?: number;
	scaleY?: number;
	fill?: ColorRepresentation | null;
	stroke?: ColorRepresentation | null;
	strokeWidth?: number;
	pixelStroke?: boolean;
	opacity?: number;
}

export class Rect {
	x: number;
	y: number;
	width: number;
	height: number;
	borderRadius: BorderRadius;
	rotation: number;
	scaleX: number;
	scaleY: number;

	fill: Color | null;
	stroke: Color | null;
	strokeWidth: number;
	pixelStroke: boolean;
	opacity: number;

	modelMatrix: Mat4;

	constructor(props: RectProps) {
		this.x = props.x ?? 0;
		this.y = props.y ?? 0;
		this.width = props.width;
		this.height = props.height;
		this.borderRadius = props.borderRadius ?? 0;
		this.rotation = props.rotation ?? 0;
		this.scaleX = props.scaleX ?? 1;
		this.scaleY = props.scaleY ?? 1;

		this.fill =
			props.fill === undefined
				? new Color()
				: props.fill === null
					? null
					: new Color(props.fill);
		this.stroke = props.stroke == null ? null : new Color(props.stroke);
		this.strokeWidth = props.strokeWidth ?? 1;
		this.pixelStroke = props.pixelStroke ?? false;
		this.opacity = props.opacity ?? 1;

		this.modelMatrix = mat4.identity();
	}

	updateModelMatrix() {
		mat4.translation([this.x, this.y, 0], this.modelMatrix);
		mat4.rotateZ(this.modelMatrix, this.rotation, this.modelMatrix);
		mat4.scale(
			this.modelMatrix,
			[this.scaleX, this.scaleY, 1],
			this.modelMatrix,
		);

		return this.modelMatrix;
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
