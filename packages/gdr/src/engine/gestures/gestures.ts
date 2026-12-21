import {
	EventManager,
	type MjolnirGestureEvent,
	type MjolnirWheelEvent,
	Pan,
	Pinch,
	type WheelDevice,
} from "mjolnir.js";

export type GesturePhase = "start" | "move" | "end";
export type GestureButton = "left" | "middle" | "right";

interface BaseGesture {
	// Position in CSS pixels, from the top left of the element.
	x: number;
	y: number;
	shiftKey: boolean;
	ctrlKey: boolean;
	altKey: boolean;
	metaKey: boolean;
	// Keeps the rest of this gesture to the handler that calls it. For a drag or
	// pinch, call it in the "start" phase so the others never see it begin.
	claim(): void;
}

// All movement is in CSS pixels since the previous event, right and down are
// positive.
export interface DragGesture extends BaseGesture {
	phase: GesturePhase;
	button: GestureButton;
	moveX: number;
	moveY: number;
}

export interface PinchGesture extends BaseGesture {
	phase: GesturePhase;
	// Change since the previous event, above 1 when the fingers move apart.
	scale: number;
	moveX: number;
	moveY: number;
}

// The same directions as dragging: scrolling up the page is a positive moveY.
export interface ScrollGesture extends BaseGesture {
	// "unknown" until there are enough events to tell a mouse from a trackpad.
	device: WheelDevice;
	moveX: number;
	moveY: number;
}

export interface GestureMap {
	drag: DragGesture;
	pinch: PinchGesture;
	scroll: ScrollGesture;
}

type GestureHandler<TType extends keyof GestureMap> = (
	gesture: GestureMap[TType],
) => void;

interface HandlerEntry {
	handler: GestureHandler<any>;
	priority: number;
}

const PIXELS_PER_LINE = 40;

/**
 * Reports what the user's hands do on an element, not what it means.
 * Share one per element, so handlers can claim a gesture from each other.
 *
 * - drag: mouse button or one finger
 * - pinch: two fingers on a touchscreen or trackpad
 * - scroll: mouse wheel or two fingers on a trackpad
 */
export class Gestures {
	readonly element: HTMLElement;

	private eventManager: EventManager;
	private handlers: Record<keyof GestureMap, HandlerEntry[]> = {
		drag: [],
		pinch: [],
		scroll: [],
	};
	private claimedBy: Partial<Record<keyof GestureMap, HandlerEntry>> = {};

	// mjolnir can send an end without a start, e.g. when the fingers of a pinch
	// are lifted one by one.
	private isDragging = false;
	private isPinching = false;

	private dragButton: GestureButton = "left";
	private lastDrag = { x: 0, y: 0 };
	private lastPinch = { x: 0, y: 0, scale: 1 };

	constructor(element: HTMLElement) {
		this.element = element;

		this.eventManager = new EventManager(element, {
			recognizers: [
				// Threshold 1 so a drag starts right away instead of after 10px.
				[Pan, { threshold: 1 }],
				// Runs together with pan, otherwise a second finger can't start a pinch
				// once the first one has moved.
				[Pinch, { trackpad: true }, "pan"],
			],
			touchAction: "none",
		});

		this.eventManager.on({
			panstart: (event) => this.onPan("start", event),
			panmove: (event) => this.onPan("move", event),
			panend: (event) => this.onPan("end", event),
			pancancel: (event) => this.onPan("end", event),
			pinchstart: (event) => this.onPinch("start", event),
			pinchmove: (event) => this.onPinch("move", event),
			pinchend: (event) => this.onPinch("end", event),
			pinchcancel: (event) => this.onPinch("end", event),
			wheel: this.onWheel,
			// Stop the browser menu from opening on a right drag.
			contextmenu: (event) => event.preventDefault(),
		});
	}

	// Handlers with a higher priority run first. Returns a function that removes
	// the handler.
	on<TType extends keyof GestureMap>(
		type: TType,
		handler: GestureHandler<TType>,
		{ priority = 0 }: { priority?: number } = {},
	): () => void {
		const entry: HandlerEntry = { handler, priority };

		this.handlers[type] = [...this.handlers[type], entry].sort(
			(a, b) => b.priority - a.priority,
		);

		return () => {
			this.handlers[type] = this.handlers[type].filter((e) => e !== entry);
			if (this.claimedBy[type] === entry) delete this.claimedBy[type];
		};
	}

	dispose() {
		this.eventManager.destroy();
		this.handlers = { drag: [], pinch: [], scroll: [] };
		this.claimedBy = {};
	}

	private emit<TType extends keyof GestureMap>(
		type: TType,
		gesture: Omit<GestureMap[TType], "claim">,
	) {
		for (const entry of this.handlers[type]) {
			const claimedBy = this.claimedBy[type];
			if (claimedBy && claimedBy !== entry) continue;

			entry.handler({
				...gesture,
				claim: () => {
					this.claimedBy[type] = entry;
				},
			});
		}
	}

	private onPan(phase: GesturePhase, event: MjolnirGestureEvent) {
		if (phase === "start") {
			delete this.claimedBy.drag;
			this.isDragging = true;
			this.dragButton = getButton(event);
			// A finger left over from a pinch still has the pinch's distance.
			this.lastDrag =
				event.maxPointers === 1
					? { x: 0, y: 0 }
					: { x: event.deltaX, y: event.deltaY };
		}
		if (!this.isDragging) return;
		if (phase === "end") this.isDragging = false;

		// mjolnir reports the distance since the pointer went down.
		const moveX = event.deltaX - this.lastDrag.x;
		const moveY = event.deltaY - this.lastDrag.y;
		this.lastDrag = { x: event.deltaX, y: event.deltaY };

		this.emit("drag", {
			...getBase(event),
			phase,
			button: this.dragButton,
			moveX,
			moveY,
		});
	}

	private onPinch(phase: GesturePhase, event: MjolnirGestureEvent) {
		const { x, y } = event.offsetCenter;

		if (phase === "start") {
			delete this.claimedBy.pinch;
			this.isPinching = true;
			this.lastPinch = { x, y, scale: 1 };
		}
		if (!this.isPinching) return;
		if (phase === "end") this.isPinching = false;

		// mjolnir reports the scale since the fingers went down.
		const scale = event.scale / this.lastPinch.scale;
		const moveX = x - this.lastPinch.x;
		const moveY = y - this.lastPinch.y;
		this.lastPinch = { x, y, scale: event.scale };

		this.emit("pinch", { ...getBase(event), phase, scale, moveX, moveY });
	}

	private onWheel = (event: MjolnirWheelEvent) => {
		const { srcEvent, device } = event;

		// Browsers send a trackpad pinch as ctrl + wheel, which already arrives as
		// a pinch.
		const isPinch = srcEvent.ctrlKey && device === "trackpad";

		// Leave the page scrollable when nothing here uses the wheel.
		if (this.handlers[isPinch ? "pinch" : "scroll"].length === 0) return;
		event.preventDefault();

		if (isPinch) return;

		const pixels =
			srcEvent.deltaMode === WheelEvent.DOM_DELTA_LINE ? PIXELS_PER_LINE : 1;

		delete this.claimedBy.scroll;
		this.emit("scroll", {
			...getBase(event),
			device,
			moveX: -srcEvent.deltaX * pixels,
			moveY: -srcEvent.deltaY * pixels,
		});
	};
}

function getBase(event: MjolnirGestureEvent | MjolnirWheelEvent) {
	const { shiftKey, ctrlKey, altKey, metaKey } = event.srcEvent as MouseEvent;
	const { x, y } = event.offsetCenter;

	return { x, y, shiftKey, ctrlKey, altKey, metaKey };
}

function getButton(event: MjolnirGestureEvent): GestureButton {
	if (event.rightButton) return "right";
	if (event.middleButton) return "middle";

	return "left";
}
