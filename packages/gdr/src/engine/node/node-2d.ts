import { type Mat4, mat4 } from "wgpu-matrix";

export interface Node2DProps {
	x?: number;
	y?: number;
	rotation?: number;
	scaleX?: number;
	scaleY?: number;
}

export class Node2D {
	x: number;
	y: number;
	rotation: number;
	scaleX: number;
	scaleY: number;

	modelMatrix: Mat4;

	constructor(props: Node2DProps = {}) {
		this.x = props.x ?? 0;
		this.y = props.y ?? 0;
		this.rotation = props.rotation ?? 0;
		this.scaleX = props.scaleX ?? 1;
		this.scaleY = props.scaleY ?? 1;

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
