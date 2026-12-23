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
}
