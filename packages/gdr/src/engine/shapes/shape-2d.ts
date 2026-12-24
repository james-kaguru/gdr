import type { Path } from "three";
import { Color, type ColorRepresentation } from "../color";
import { Node2D, type Node2DProps } from "../node";

export interface Shape2DProps extends Node2DProps {
	stroke?: ColorRepresentation | null;
	strokeWidth?: number;
	pixelStroke?: boolean;
	opacity?: number;
}

export abstract class Shape2D extends Node2D {
	stroke: Color | null;
	strokeWidth: number;
	pixelStroke: boolean;
	opacity: number;

	constructor(props: Shape2DProps = {}) {
		super(props);

		this.stroke = props.stroke == null ? null : new Color(props.stroke);
		this.strokeWidth = props.strokeWidth ?? 1;
		this.pixelStroke = props.pixelStroke ?? false;
		this.opacity = props.opacity ?? 1;
	}

	abstract getPath(): Path;
}
