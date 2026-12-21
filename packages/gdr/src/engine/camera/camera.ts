import { Vector3 } from "@math.gl/core/matrix";
import { type Mat4, mat4 } from "wgpu-matrix";
import { Node3D } from "../node/node-3d";

export abstract class Camera extends Node3D {
	target: Vector3;
	up: Vector3;

	viewMatrix: Mat4;
	projectionMat: Mat4;

	constructor() {
		super();

		this.target = new Vector3(0, 0, 0);
		this.up = new Vector3(0, 1, 0);

		this.viewMatrix = mat4.identity();
		this.projectionMat = mat4.identity();
	}

	abstract updateProjectionMatrix(): Mat4;

	updateViewMatrix() {
		mat4.lookAt(this.position, this.target, this.up, this.viewMatrix);

		return this.viewMatrix;
	}

	updateCameraMatrix() {
		return {
			viewMat: this.updateViewMatrix(),
			projectionMat: this.updateProjectionMatrix(),
		};
	}
}
