/**
 * The codec tells glyph's Wasm engine which instance buffers to write.
 *
 * We reuse glyph's portable MSDF and decoration techniques and add the system lanes this renderer needs.
 */
import type {
	CodecCapabilitySet,
	CodecDescriptor,
	CodecIdFactory,
} from "@pmndrs/glyph";
import {
	createDecorationCodecProgram,
	createRasterCodecProgram,
	decorationSchema,
	defineCodecBuffers,
	id,
	msdfCodec,
	msdfSchema,
} from "@pmndrs/glyph/core";

const NAMESPACE = "webgpu-example";

const system = defineCodecBuffers({
	// Required by the engine. Published, but our shaders do not read it.
	stableGlyphId: {
		id: id.buffer(`${NAMESPACE}/stable-glyph`),
		scalar: "u32",
		lanes: ["stableGlyphId"],
	},
	// Row of the shared placement table that offsets this glyph, so moving a line does not rewrite its glyphs.
	placementSlot: {
		id: id.buffer(`${NAMESPACE}/placement-slot`),
		scalar: "u32",
		lanes: ["placementSlot"],
	},
});

const capabilitySet: CodecCapabilitySet = {
	capabilities: [
		"storage-buffers",
		"alias-vec2",
		"alias-vec4",
		"ordered-direct",
	],
	maxBufferBytes: 16 * 1024 * 1024,
	updateAlignment: 4,
	coalesceGapBytes: 128,
	rangeCallPenaltyBytes: 256,
	maxBuffersPerDraw: 8,
	maxResourcesPerDraw: 4,
	maxIndirectDraws: 0,
	fragmentationBudget: 8,
	wholeBufferThresholdBasisPoints: 7_500,
};

/** `direct` gives every text its own draw, with its own transform and material uniforms. */
const transformMode = "direct";

export function codecDescriptor(ids: CodecIdFactory): CodecDescriptor {
	return {
		capabilitySets: [capabilitySet],
		programs: [
			createRasterCodecProgram(msdfCodec, {
				namespace: NAMESPACE,
				system,
				capabilitySet,
				transformMode,
				ids,
			}),
			createDecorationCodecProgram({
				techniqueId: ids.technique(decorationSchema.technique),
				programId: ids.program(decorationSchema.technique, NAMESPACE),
				system: { stableGlyphId: system.stableGlyphId },
				transformMode,
			}),
		],
	};
}

/** Vertex buffers in slot order; the slot is also the shader's `@location`. */
export type VertexInputs = readonly {
	readonly id: number;
	readonly format: GPUVertexFormat;
	readonly stride: number;
}[];

export const GLYPH_INPUTS: VertexInputs = [
	{ id: msdfSchema.buffers.rect.id, format: "float32x4", stride: 16 },
	{ id: msdfSchema.buffers.color.id, format: "float32x4", stride: 16 },
	{ id: msdfSchema.buffers.effectColor.id, format: "uint32x2", stride: 8 },
	{ id: msdfSchema.buffers.effect.id, format: "float32x4", stride: 16 },
	{ id: system.placementSlot.id, format: "uint32", stride: 4 },
];

export const DECORATION_INPUTS: VertexInputs = [
	{ id: decorationSchema.buffers.rect.id, format: "float32x4", stride: 16 },
	{ id: decorationSchema.buffers.packed.id, format: "uint32x2", stride: 8 },
];
