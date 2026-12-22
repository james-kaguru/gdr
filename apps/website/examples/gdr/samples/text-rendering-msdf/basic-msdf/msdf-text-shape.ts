// Ported from https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf
import type { MsdfFontAtlas } from "./msdf-font-atlas";
import type { MsdfChar, MsdfTextMeasurements } from "./types";

export class MsdfTextShape {
	measurements: MsdfTextMeasurements;
	// x, y, charIndex and one unused float for each printed character.
	charArray: Float32Array;

	constructor(
		private atlas: MsdfFontAtlas,
		private text: string,
		{ centered = false }: { centered?: boolean } = {},
	) {
		this.measurements = this.measure();
		this.charArray = this.createCharArray(centered);
	}

	private createCharArray(centered: boolean) {
		const { height, lineWidths } = this.measurements;
		const charArray = new Float32Array(this.text.length * 4);
		let offset = 0;

		this.measure((x, y, line, char) => {
			charArray[offset] = centered ? x - lineWidths[line] / 2 : x;
			charArray[offset + 1] = centered ? y + height / 2 : y;
			charArray[offset + 2] = char.charIndex;
			offset += 4;
		});

		return charArray;
	}

	private measure(
		charCallback?: (x: number, y: number, line: number, char: MsdfChar) => void,
	): MsdfTextMeasurements {
		const { atlas, text } = this;

		let maxWidth = 0;
		const lineWidths: number[] = [];

		let textOffsetX = 0;
		let textOffsetY = 0;
		let line = 0;
		let printedCharCount = 0;
		let nextCharCode = text.charCodeAt(0);

		for (let i = 0; i < text.length; ++i) {
			const charCode = nextCharCode;
			nextCharCode = i < text.length - 1 ? text.charCodeAt(i + 1) : -1;

			switch (charCode) {
				case 10: // Newline
					lineWidths.push(textOffsetX);
					line++;
					maxWidth = Math.max(maxWidth, textOffsetX);
					textOffsetX = 0;
					textOffsetY -= atlas.lineHeight;
					break;
				case 13: // CR
					break;
				case 32: // Space
					// For spaces, advance the offset without actually adding a character.
					textOffsetX += atlas.getXAdvance(charCode);
					break;
				default: {
					if (charCallback) {
						charCallback(
							textOffsetX,
							textOffsetY,
							line,
							atlas.getChar(charCode),
						);
					}
					textOffsetX += atlas.getXAdvance(charCode, nextCharCode);
					printedCharCount++;
				}
			}
		}

		lineWidths.push(textOffsetX);
		maxWidth = Math.max(maxWidth, textOffsetX);

		return {
			width: maxWidth,
			height: lineWidths.length * atlas.lineHeight,
			lineWidths,
			printedCharCount,
		};
	}
}
