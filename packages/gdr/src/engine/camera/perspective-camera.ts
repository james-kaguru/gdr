import { mat4 } from "wgpu-matrix";
import { Camera } from "./camera";

interface PerspectiveCameraProps {
	// vertical field of view in radians
	fov: number;
	aspect: number;
	near: number;
	far: number;
}

export class PerspectiveCamera extends Camera {
	fov: number;
	aspect: number;
	near: number;
	far: number;

	constructor(props: PerspectiveCameraProps) {
		super();

		this.fov = props.fov;
		this.aspect = props.aspect;
		this.near = props.near;
		this.far = props.far;
	}

	updateProjectionMatrix() {
		mat4.perspective(
			this.fov,
			this.aspect,
			this.near,
			this.far,
			this.projectionMat,
		);

		return this.projectionMat;
	}
}
