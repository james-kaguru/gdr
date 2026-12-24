import { Node3D } from "../../node";
import type { MsdfFont } from "./msdf-font";
import { MsdfTextShape } from "./msdf-text-shape";
import type { MsdfColor, MsdfTextFormattingOptions } from "./types";

export class MsdfText extends Node3D {
	font: MsdfFont;
	color: MsdfColor;
	fontSize: number;

	text!: string;
	shape!: MsdfTextShape;

	private centered: boolean;

	constructor(
		font: MsdfFont,
		text: string,
		{
			centered = false,
			fontSize = 1,
			color = [1, 1, 1, 1],
		}: MsdfTextFormattingOptions = {},
	) {
		super();
		this.font = font;
		this.color = color;
		this.fontSize = fontSize;
		this.centered = centered;
		this.setText(text);
	}

	setText(text: string) {
		if (text === this.text) return;
		this.text = text;

		this.shape = new MsdfTextShape(this.font, text, {
			centered: this.centered,
		});
	}
}
