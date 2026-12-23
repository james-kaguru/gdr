// The kerning map stores a spare map of character ID pairs with an associated
// X offset that should be applied to the character spacing when the second
// character ID is rendered after the first.
export type KerningMap = Map<number, Map<number, number>>;

export interface MsdfChar {
	id: number;
	index: number;
	char: string;
	width: number;
	height: number;
	xoffset: number;
	yoffset: number;
	xadvance: number;
	chnl: number;
	x: number;
	y: number;
	page: number;
	charIndex: number;
}

// The parts of the .json file that are used here.
export interface MsdfFontJson {
	pages: string[];
	chars: MsdfChar[];
	common: { lineHeight: number; scaleW: number; scaleH: number };
	kernings?: { first: number; second: number; amount: number }[];
}

export interface MsdfTextMeasurements {
	width: number;
	height: number;
	lineWidths: number[];
	printedCharCount: number;
}

export type MsdfColor = [r: number, g: number, b: number, a: number];

export interface MsdfTextFormattingOptions {
	centered?: boolean;
	// The height of one line, in world units.
	fontSize?: number;
	color?: MsdfColor;
}
