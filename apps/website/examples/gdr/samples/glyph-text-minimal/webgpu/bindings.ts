/** The host-side values glyph hands back to us while decoding. */
import type {
	CodecProgram,
	GlyphBatchBindingInput,
	GlyphBindingSet,
	GlyphBufferBindingInput,
	GlyphInstanceSpanBindingInput,
	GlyphRootInstanceBindingInput,
} from "@pmndrs/glyph";
import type { Atlas } from "./atlas.ts";

export type Rgb = readonly [red: number, green: number, blue: number];

/**
 * Per-text (or per-span) shader parameters. The renderer reads them on every draw, so mutating one animates
 * text without reshaping it.
 */
export interface TextMaterial {
	/** Replaces the fill with a gradient moving along the line. sRGB, 0-1. Period in px, speed in rad/s. */
	gradient?: { from: Rgb; to: Rgb; period: number; speed: number };
	/** Bobs glyphs up and down. Amplitude and wavelength in px, speed in rad/s. */
	wave?: { amplitude: number; wavelength: number; speed: number };
}

/**
 * Also read on every draw. Places the text in the world, on the z = 0 plane with y up.
 *
 * `x` and `y` are where the text's anchor goes (`constraints.anchor`, top left by default). `scale` is world units per
 * pixel of text, and `rotation` is counterclockwise in radians. Both pivot around the anchor.
 */
export interface TextTransform {
	x: number;
	y: number;
	scale: number;
	rotation: number;
}

/** The transform the renderer receives: the app's fields plus the anchor offset `Text` keeps up to date. */
export interface DrawTransform extends TextTransform {
	/** `measure().anchorOffset`: moves the anchor point to the transform's origin. */
	anchorX: number;
	anchorY: number;
}

export interface ProgramBinding {
	readonly program: CodecProgram;
}
export interface BufferBinding {
	readonly input: GlyphBufferBindingInput<ProgramBinding>;
}
export interface SpanBinding {
	readonly input: GlyphInstanceSpanBindingInput<
		Atlas,
		BufferBinding,
		ProgramBinding
	>;
}
export interface BatchBinding {
	readonly input: GlyphBatchBindingInput<
		Atlas,
		BufferBinding,
		ProgramBinding,
		TextMaterial,
		SpanBinding
	>;
}
export interface InstanceBinding {
	readonly input: GlyphRootInstanceBindingInput<
		Atlas,
		BufferBinding,
		ProgramBinding,
		TextMaterial,
		DrawTransform,
		SpanBinding
	>;
}

export interface Bindings extends GlyphBindingSet {
	readonly resource: Atlas;
	readonly buffer: BufferBinding;
	readonly program: ProgramBinding;
	readonly material: TextMaterial;
	readonly transform: DrawTransform;
	readonly batch: BatchBinding;
	readonly instance: InstanceBinding;
	readonly instanceSpan: SpanBinding;
	readonly materialInput: TextMaterial;
	readonly transformInput: DrawTransform;
}
