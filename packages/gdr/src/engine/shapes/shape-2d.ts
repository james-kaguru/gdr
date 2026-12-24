import type { Path } from "three";
import { Color, type ColorRepresentation } from "../color";
import { Node2D, type Node2DProps } from "../node";

export interface Shape2DProps extends Node2DProps {
	stroke?: ColorRepresentation | null;
	strokeWidth?: number;
	pixelStroke?: boolean;
	lineJoin?: CanvasLineJoin;
	lineCap?: CanvasLineCap;
	opacity?: number;
}

export abstract class Shape2D extends Node2D {
	stroke: Color | null;
	strokeWidth: number;
	pixelStroke: boolean;
	lineJoin: CanvasLineJoin;
	lineCap: CanvasLineCap;
	opacity: number;

	private _version = 0;

	constructor(props: Shape2DProps = {}) {
		super(props);

		this.stroke = props.stroke == null ? null : new Color(props.stroke);
		this.strokeWidth = props.strokeWidth ?? 1;
		this.pixelStroke = props.pixelStroke ?? false;
		this.lineJoin = props.lineJoin ?? "miter";
		this.lineCap = props.lineCap ?? "butt";
		this.opacity = props.opacity ?? 1;
	}

	get version() {
		return this._version;
	}

	protected pathChanged() {
		this._version++;
	}

	abstract getPath(): Path;
}
