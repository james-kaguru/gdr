import { Vector3 } from "@math.gl/core/matrix";
import type { OrthographicCamera } from "../camera";
import type {
	DragGesture,
	Gestures,
	PinchGesture,
	ScrollGesture,
} from "../gestures";

// Pixels of scrolling that zoom by a factor of e. Browsers use the same 100 to
// report a trackpad pinch, so scrolling and pinching zoom equally fast.
const PIXELS_PER_ZOOM = 100;

// One notch of a mouse wheel can be 4 or over 100 pixels, depending on the system
// and how fast it turns. This keeps the big ones from jumping, at about 35%.
const MAX_ZOOM_PIXELS = 30;

/**
 * Moves an OrthographicCamera around a 2D canvas, with the same input as Figma:
 *
 * - scroll, two fingers on a trackpad: pan (shift makes a mouse wheel pan sideways)
 * - ctrl or cmd + scroll, pinch: zoom at the cursor
 * - middle drag: pan
 * - left drag / one finger: pan, unless dragToPan is off
 *
 * Turn dragToPan off when a left drag should do something else, like selecting.
 * Everything else keeps working. Changes apply to the camera right away, so
 * there is no update() to call.
 */
export class PanZoomControls {
	camera: OrthographicCamera;

	enabled = true;
	dragToPan = true;

	zoomSpeed = 1;
	// Only for scrolling. Drags always stay under the cursor.
	scrollSpeed = 1;
	minZoom = 0.02;
	maxZoom = 256;

	private isPanning = false;
	private removeHandlers: (() => void)[];

	// scratch vectors, reused to avoid allocating on every event
	private before = new Vector3();
	private after = new Vector3();

	constructor(camera: OrthographicCamera, gestures: Gestures) {
		this.camera = camera;

		this.removeHandlers = [
			gestures.on("drag", this.onDrag),
			gestures.on("pinch", this.onPinch),
			gestures.on("scroll", this.onScroll),
		];
	}

	// The gestures can be shared, so whoever made them disposes them.
	dispose() {
		for (const remove of this.removeHandlers) remove();
	}

	// Moves the canvas in CSS pixels, like the drag that would cause it.
	pan(moveX: number, moveY: number) {
		const { zoom } = this.camera;

		// The camera goes the opposite way, so the content follows the cursor.
		// Y is not negated because it is already flipped between screen and world.
		this.camera.translate(-moveX / zoom, moveY / zoom);
	}

	// Multiplies the zoom, keeping the world point under (x, y) where it is.
	// x and y are CSS pixels from the top left of the canvas.
	zoomAt(x: number, y: number, scale: number) {
		const { camera, before, after } = this;

		camera.screenToWorld(x, y, before);
		camera.zoom = Math.max(
			this.minZoom,
			Math.min(this.maxZoom, camera.zoom * scale),
		);
		camera.screenToWorld(x, y, after);

		// Undo however far that point slid away.
		camera.translate(before.x - after.x, before.y - after.y);
	}

	private onDrag = (drag: DragGesture) => {
		// Decided once, so switching tools halfway doesn't change the drag.
		if (drag.phase === "start") {
			this.isPanning =
				drag.button === "middle" || (drag.button === "left" && this.dragToPan);
		}

		if (this.enabled && this.isPanning) this.pan(drag.moveX, drag.moveY);

		if (drag.phase === "end") this.isPanning = false;
	};

	private onPinch = (pinch: PinchGesture) => {
		if (!this.enabled) return;

		// Pan first, so the point between the fingers is back under them before
		// zooming around it.
		this.pan(pinch.moveX, pinch.moveY);
		this.zoomAt(pinch.x, pinch.y, pinch.scale ** this.zoomSpeed);
	};

	private onScroll = (scroll: ScrollGesture) => {
		if (!this.enabled) return;

		if (scroll.ctrlKey || scroll.metaKey) {
			const pixels = Math.max(
				-MAX_ZOOM_PIXELS,
				Math.min(MAX_ZOOM_PIXELS, scroll.moveY),
			);
			const scale = Math.exp((pixels / PIXELS_PER_ZOOM) * this.zoomSpeed);

			this.zoomAt(scroll.x, scroll.y, scale);
			return;
		}

		const moveX = scroll.moveX * this.scrollSpeed;
		const moveY = scroll.moveY * this.scrollSpeed;

		if (scroll.shiftKey && moveX === 0) {
			// Some browsers already turn shift + wheel sideways, others leave it to us.
			this.pan(moveY, 0);
		} else {
			this.pan(moveX, moveY);
		}
	};
}
