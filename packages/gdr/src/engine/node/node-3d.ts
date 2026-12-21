import { Quaternion, Vector3 } from "@math.gl/core/matrix";
import { type Mat4, mat4 } from "wgpu-matrix";
import { Rotation } from "./rotation";

export class Node3D {
	position: Vector3;
	scale: Vector3;

	// source of truth for rotation; `rotation` is a friendlier view of it
	quaternion: Quaternion;
	readonly rotation: Rotation;

	modelMatrix: Mat4;

	private rotationMatrix = mat4.identity();

	constructor() {
		this.position = new Vector3(0, 0, 0);
		this.scale = new Vector3(1, 1, 1);
		this.quaternion = new Quaternion();
		this.modelMatrix = mat4.identity();

		// euler -> quaternion whenever rotation.x/y/z is assigned
		this.rotation = new Rotation(() => {
			this.rotation.toQuaternion(this.quaternion);
		});
	}

	// quaternion -> euler; use this instead of mutating `quaternion` in place
	// so rotation.x/y/z stays in sync
	setQuaternion(quaternion: Quaternion) {
		this.quaternion.copy(quaternion);
		this.rotation.setFromQuaternion(quaternion);
	}

	updateModelMatrix() {
		mat4.fromQuat(this.quaternion, this.rotationMatrix);

		mat4.translation(this.position, this.modelMatrix);
		mat4.multiply(this.modelMatrix, this.rotationMatrix, this.modelMatrix);
		mat4.scale(this.modelMatrix, this.scale, this.modelMatrix);

		return this.modelMatrix;
	}
}
