import type { Color, Vec4 } from "gdr";

export function toPaint(color: Color | null, opacity: number): Vec4 {
	if (!color) return [0, 0, 0, 0];

	const { r, g, b, a } = color;
	return [r, g, b, a * opacity];
}
