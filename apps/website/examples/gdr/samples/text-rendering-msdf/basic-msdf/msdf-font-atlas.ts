// Ported from https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf
import type { KerningMap, MsdfChar, MsdfFontJson } from "./types";

export class MsdfFontAtlas {
	charCount: number;
	defaultChar: MsdfChar;
	constructor(
		public pages: ImageBitmap[],
		public common: MsdfFontJson["common"],
		public chars: { [x: number]: MsdfChar },
		public kernings: KerningMap,
	) {
		const charArray = Object.values(chars);
		this.charCount = charArray.length;
		this.defaultChar = charArray[0];
	}

	static async load(fontJsonUrl: string): Promise<MsdfFontAtlas> {
		const response = await fetch(fontJsonUrl);
		if (!response.ok)
			throw new Error(`got ${response.status} loading ${fontJsonUrl}`);

		const json: MsdfFontJson = await response.json();

		const i = fontJsonUrl.lastIndexOf("/");
		const baseUrl = fontJsonUrl.substring(0, i + 1);

		const pages = await Promise.all(
			json.pages.map((pageUrl) => loadImage(baseUrl + pageUrl)),
		);

		const chars: { [x: number]: MsdfChar } = {};
		for (const [i, char] of json.chars.entries()) {
			chars[char.id] = char;
			chars[char.id].charIndex = i;
		}

		const kernings: KerningMap = new Map();

		if (json.kernings) {
			for (const kearning of json.kernings) {
				let charKerning = kernings.get(kearning.first);
				if (!charKerning) {
					charKerning = new Map<number, number>();
					kernings.set(kearning.first, charKerning);
				}
				charKerning.set(kearning.second, kearning.amount);
			}
		}

		return new MsdfFontAtlas(pages, json.common, chars, kernings);
	}

	get lineHeight() {
		return this.common.lineHeight;
	}

	getChar(charCode: number): MsdfChar {
		let char = this.chars[charCode];
		if (!char) {
			char = this.defaultChar;
		}
		return char;
	}

	// Gets the distance in pixels a line should advance for a given character code. If the upcoming
	// character code is given any kerning between the two characters will be taken into account.
	getXAdvance(charCode: number, nextCharCode = -1): number {
		const char = this.getChar(charCode);
		if (nextCharCode >= 0) {
			const kerning = this.kernings.get(charCode);
			if (kerning) {
				return char.xadvance + (kerning.get(nextCharCode) ?? 0);
			}
		}
		return char.xadvance;
	}
}

async function loadImage(url: string) {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`got ${response.status} loading ${url}`);

	return createImageBitmap(await response.blob());
}
