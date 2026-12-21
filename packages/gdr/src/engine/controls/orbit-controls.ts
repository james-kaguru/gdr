import { Vector3 } from "@math.gl/core/matrix";
import { type Camera, PerspectiveCamera } from "../camera";
import type {
	DragGesture,
	Gestures,
	PinchGesture,
	ScrollGesture,
} from "../gestures";

type DragMode = "rotate" | "pan" | "zoom";

// keeps the camera from reaching the poles, where lookAt's up vector breaks down
const POLAR_EPSILON = 1e-4;

/**
 * Orbits a camera around camera.target (assumes a Y-up world). Uses the same
 * input as the three.js OrbitControls:
 *
 * - left drag / one finger: rotate
 * - right drag: pan
 * - middle drag, wheel, two finger scroll, pinch: zoom
 * - two fingers on a touchscreen: zoom and pan
 * - shift, ctrl or cmd swaps rotate and pan
 *
 * rotate(), pan() and zoom() only accumulate deltas; call update() once per
 * frame to apply them to camera.position / camera.target.
 */
export class OrbitControls {
	camera: Camera;
	element: HTMLElement;

	enabled = true;

	rotateSpeed = 1;
	panSpeed = 1;
	zoomSpeed = 1;

	minDistance = 0.01;
	maxDistance = Infinity;

	// polar angle limits in radians (0 = looking straight down from above, PI = from below)
	minPolarAngle = 0;
	maxPolarAngle = Math.PI;

	// when on, rotating and panning ease out instead of stopping dead
	enableDamping = false;
	dampingFactor = 0.05;

	// camera position relative to the target, in spherical coordinates
	private radius = 1;
	private azimuth = 0; // angle around the Y axis
	private polar = Math.PI / 2; // angle down from the +Y axis

	// pending input, applied in update()
	private azimuthDelta = 0;
	private polarDelta = 0;
	private zoomScale = 1;
	private panDelta = new Vector3();

	private dragMode: DragMode = "rotate";
	private removeHandlers: (() => void)[];

	// scratch vectors, reused to avoid per-frame allocations
	private offset = new Vector3();
	private forward = new Vector3();
	private right = new Vector3();
	private cameraUp = new Vector3();

	constructor(camera: Camera, gestures: Gestures) {
		this.camera = camera;
		this.element = gestures.element;

		this.removeHandlers = [
			gestures.on("drag", this.onDrag),
			gestures.on("pinch", this.onPinch),
			gestures.on("scroll", this.onScroll),
		];

		this.syncFromCamera();
	}

	// re-read the spherical coordinates from the camera;
	// call this after moving camera.position or camera.target by hand
	syncFromCamera() {
		this.offset.copy(this.camera.position).subtract(this.camera.target);

		this.radius = Math.max(this.offset.len(), this.minDistance);
		this.azimuth = Math.atan2(this.offset.x, this.offset.z);
		this.polar = Math.acos(
			Math.max(-1, Math.min(1, this.offset.y / this.radius)),
		);
	}

	// applies the pending input to the camera; call once per frame
	update() {
		const { position, target } = this.camera;

		// With damping, every frame uses up a part of what is left.
		const amount = this.enableDamping ? this.dampingFactor : 1;

		this.azimuth += this.azimuthDelta * amount;
		this.polar += this.polarDelta * amount;
		this.radius *= this.zoomScale;

		this.polar = Math.max(
			Math.max(this.minPolarAngle, POLAR_EPSILON),
			Math.min(
				Math.min(this.maxPolarAngle, Math.PI - POLAR_EPSILON),
				this.polar,
			),
		);
		this.radius = Math.max(
			this.minDistance,
			Math.min(this.maxDistance, this.radius),
		);

		target.addScaledVector(this.panDelta, amount);

		// spherical -> cartesian, Y up
		const sinPolar = Math.sin(this.polar);
		this.offset.set(
			this.radius * sinPolar * Math.sin(this.azimuth),
			this.radius * Math.cos(this.polar),
			this.radius * sinPolar * Math.cos(this.azimuth),
		);

		position.copy(target).add(this.offset);

		this.azimuthDelta *= 1 - amount;
		this.polarDelta *= 1 - amount;
		this.panDelta.scale(1 - amount);
		this.zoomScale = 1;
	}

	// The gestures can be shared, so whoever made them disposes them.
	dispose() {
		for (const remove of this.removeHandlers) remove();
	}

	// Moves in CSS pixels, like the drag that would cause it.
	rotate(moveX: number, moveY: number) {
		// dragging the full height of the canvas turns the camera one full revolution
		const anglePerPixel =
			((2 * Math.PI) / this.element.clientHeight) * this.rotateSpeed;

		this.azimuthDelta -= moveX * anglePerPixel;
		this.polarDelta -= moveY * anglePerPixel;
	}

	pan(moveX: number, moveY: number) {
		const { position, target, up } = this.camera;

		// world units covered by one pixel at the target's distance,
		// so the point under the cursor follows the cursor
		const fov =
			this.camera instanceof PerspectiveCamera ? this.camera.fov : Math.PI / 3;
		const worldPerPixel =
			((2 * this.radius * Math.tan(fov / 2)) / this.element.clientHeight) *
			this.panSpeed;

		// the camera's own right and up axes in world space
		this.forward.copy(target).subtract(position).normalize();
		this.right.copy(this.forward).cross(up).normalize();
		this.cameraUp.copy(this.right).cross(this.forward);

		this.panDelta.addScaledVector(this.right, -moveX * worldPerPixel);
		this.panDelta.addScaledVector(this.cameraUp, moveY * worldPerPixel);
	}

	// A scale of 2 halves the distance to the target.
	zoom(scale: number) {
		this.zoomScale /= scale ** this.zoomSpeed;
	}

	private onDrag = (drag: DragGesture) => {
		if (!this.enabled) return;

		// Decided once, so letting go of shift halfway doesn't change the drag.
		if (drag.phase === "start") this.dragMode = getDragMode(drag);

		if (this.dragMode === "rotate") this.rotate(drag.moveX, drag.moveY);
		else if (this.dragMode === "pan") this.pan(drag.moveX, drag.moveY);
		else this.zoom(getZoomScale(-drag.moveY));
	};

	private onPinch = (pinch: PinchGesture) => {
		if (!this.enabled) return;

		this.zoom(pinch.scale);
		this.pan(pinch.moveX, pinch.moveY);
	};

	private onScroll = (scroll: ScrollGesture) => {
		if (!this.enabled) return;

		this.zoom(getZoomScale(scroll.moveY));
	};
}

function getDragMode(drag: DragGesture): DragMode {
	if (drag.button === "middle") return "zoom";

	const hasModifier = drag.shiftKey || drag.ctrlKey || drag.metaKey;

	return (drag.button === "right") === hasModifier ? "rotate" : "pan";
}

// 5% closer for every 100 pixels, about one notch of a mouse wheel.
function getZoomScale(pixels: number) {
	return 0.95 ** (-pixels / 100);
}
