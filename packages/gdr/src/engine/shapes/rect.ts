import { type Mat4, mat4 } from "wgpu-matrix";
import { Color, type ColorRepresentation } from "../color";

export interface RectProps {
	x?: number;
	y?: number;
	width: number;
	height: number;
	// Radians, counter-clockwise, around (x, y).
	rotation?: number;
	scaleX?: number;
	scaleY?: number;
	// null draws no fill or no outline, like leaving out fill() or stroke().
	fill?: ColorRepresentation | null;
	stroke?: ColorRepresentation | null;
	strokeWidth?: number;
	// Multiplies the alpha of fill and stroke, like globalAlpha.
	opacity?: number;
}

/**
 * A rectangle, described the way Canvas 2D draws one:
 *
 *   ctx.translate(x, y); ctx.rotate(rotation); ctx.scale(scaleX, scaleY);
 *   ctx.fillRect(0, 0, width, height);
 *
 * It only holds data and knows nothing about the GPU.
 *
 * World units, y up (see OrthographicCamera). (x, y) is the corner the rect grows
 * from: it covers x..x + width and y..y + height before rotating, so with y up
 * that is the bottom left corner, where on a canvas it would be the top left.
 */
export class Rect {
	x: number;
	y: number;
	width: number;
	height: number;
	rotation: number;
	scaleX: number;
	scaleY: number;

	fill: Color | null;
	stroke: Color | null;
	strokeWidth: number;
	opacity: number;

	// Position, rotation and scale only. width and height stay out of it, so a
	// stroke keeps its width when the rect is resized.
	modelMatrix: Mat4;

	constructor(props: RectProps) {
		this.x = props.x ?? 0;
		this.y = props.y ?? 0;
		this.width = props.width;
		this.height = props.height;
		this.rotation = props.rotation ?? 0;
		this.scaleX = props.scaleX ?? 1;
		this.scaleY = props.scaleY ?? 1;

		// Black like Canvas's default fillStyle. new Color(value) copies, so a
		// Color passed in isn't shared with whoever passed it.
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

	// Same order as Node3D: translate, then rotate, then scale.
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
