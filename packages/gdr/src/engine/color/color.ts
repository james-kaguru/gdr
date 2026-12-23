export type ColorRepresentation = Color | string | number;

export class Color {
	r = 0;
	g = 0;
	b = 0;
	a = 1;

	constructor();
	constructor(value: ColorRepresentation);
	constructor(r: number, g: number, b: number, a?: number);
	constructor(value?: ColorRepresentation, g?: number, b?: number, a?: number) {
		if (value === undefined) return;

		if (typeof value === "number" && g !== undefined && b !== undefined) {
			this.setRGB(value, g, b, a);
		} else {
			this.set(value);
		}
	}

	set(value: ColorRepresentation) {
		if (value instanceof Color) return this.copy(value);
		if (typeof value === "number") return this.setHex(value);
		return this.setStyle(value);
	}

	setRGB(r: number, g: number, b: number, a = 1) {
		this.r = r;
		this.g = g;
		this.b = b;
		this.a = a;
		return this;
	}

	setHex(hex: number, a = 1) {
		return this.setRGB(
			srgbToLinear(((hex >> 16) & 255) / 255),
			srgbToLinear(((hex >> 8) & 255) / 255),
			srgbToLinear((hex & 255) / 255),
			a,
		);
	}

	setStyle(style: string) {
		const css = style.trim().toLowerCase();

		const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(css);
		if (hex) {
			let digits = hex[1];
			if (digits.length <= 4) {
				digits = [...digits].map((c) => c + c).join("");
			}

			const byte = (i: number) => parseInt(digits.slice(i, i + 2), 16);
			const a = digits.length === 8 ? byte(6) / 255 : 1;
			return this.setHex(parseInt(digits.slice(0, 6), 16), a);
		}

		const rgb = /^rgba?\(([^)]*)\)$/.exec(css);
		if (rgb) {
			const values = rgb[1].split(",").map(parseFloat);
			const [r, g, b, a = 1] = values;

			if (
				(values.length === 3 || values.length === 4) &&
				!values.some(Number.isNaN)
			) {
				return this.setRGB(
					srgbToLinear(r / 255),
					srgbToLinear(g / 255),
					srgbToLinear(b / 255),
					a,
				);
			}
		}

		throw new Error(`Color: can't read "${style}" as a color`);
	}

	copy(color: Color) {
		return this.setRGB(color.r, color.g, color.b, color.a);
	}

	clone() {
		return new Color().copy(this);
	}

	toArray<T extends number[] | Float32Array>(
		array: T = [] as number[] as T,
		offset = 0,
	) {
		array[offset] = this.r;
		array[offset + 1] = this.g;
		array[offset + 2] = this.b;
		array[offset + 3] = this.a;
		return array;
	}
}

function srgbToLinear(c: number) {
	return c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}
