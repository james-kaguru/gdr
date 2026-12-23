import { Vector3 } from "@math.gl/core/matrix";
import { mat4 } from "wgpu-matrix";
import { Camera } from "./camera";

interface OrthographicCameraProps {
	// size of the canvas in CSS pixels, not its (possibly larger) texture size
	width: number;
	height: number;
	// screen pixels covered by one world unit
	zoom?: number;
	near?: number;
	far?: number;
}

/**
 * A flat camera for 2D scenes: things don't get smaller with distance. It looks
 * down the Z axis at the XY plane, with Y up like the rest of the engine.
 *
 * At zoom 1, one world unit is one CSS pixel and camera.position is the point
 * in the middle of the canvas. Set width and height again when the canvas
 * resizes.
 */
export class OrthographicCamera extends Camera {
	width: number;
	height: number;
	zoom: number;
	near: number;
	far: number;

	constructor(props: OrthographicCameraProps) {
		super();

		this.width = props.width;
		this.height = props.height;
		this.zoom = props.zoom ?? 1;
		// Distance doesn't affect size here, so the range can reach behind the
		// camera. That leaves z free for layering.
		this.near = props.near ?? -1000;
		this.far = props.far ?? 1000;

		// lookAt needs the camera and its target to be apart.
		this.position.set(0, 0, 1);
	}

	updateProjectionMatrix() {
		const halfWidth = this.width / 2 / this.zoom;
		const halfHeight = this.height / 2 / this.zoom;

		mat4.ortho(
			-halfWidth,
			halfWidth,
			-halfHeight,
			halfHeight,
			this.near,
			this.far,
			this.projectionMat,
		);

		return this.projectionMat;
	}

	// Moves the camera in world units. The target moves along, otherwise the
	// camera would turn instead of slide.
	translate(x: number, y: number) {
		this.position.x += x;
		this.position.y += y;
		this.target.x += x;
		this.target.y += y;
	}

	// The world point (at z = 0) under a point on the canvas, given in CSS pixels
	// from its top left like the positions in Gestures.
	screenToWorld(x: number, y: number, dst = new Vector3()) {
		return dst.set(
			this.position.x + (x - this.width / 2) / this.zoom,
			// Down is positive on screen, up is positive in the world.
			this.position.y - (y - this.height / 2) / this.zoom,
			0,
		);
	}
}
