import { MSDF_GLYPH_TABLE_LAYER_STEP } from "@pmndrs/glyph/core";

/** Group 0, shared by both pipelines. `Draw` must match `writeDraw` in renderer.ts. */
const COMMON = /* wgsl */ `
struct Frame {
  viewMatrix: mat4x4f,
  projectionMatrix: mat4x4f,
  time: f32,
}

struct Draw {
  position: vec2f,
  rotation: vec2f, // cos, sin
  wave: vec3f,     // amplitude, wavelength, speed
  scale: f32,
  gradient: vec3f, // mix amount, period, speed
  gradientFrom: vec3f,
  gradientTo: vec3f,
  anchor: vec2f,   // measure().anchorOffset: moves the text's anchor to its position
}

@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var<uniform> draw: Draw;

const TAU = 6.2831853;

/**
 * Paragraph space is in pixels with y down, the world has y up. This maps a point through the text's transform into
 * the world, on the z = 0 plane, and then through the camera to clip space.
 * The anchor offset comes first, so the anchor lands on \`position\` and scale and rotation pivot around it.
 */
fn project(local: vec2f) -> vec4f {
  let p = (local + draw.anchor) * vec2f(1.0, -1.0) * draw.scale;
  let r = draw.rotation;
  let world = vec2f(p.x * r.x - p.y * r.y, p.x * r.y + p.y * r.x) + draw.position;
  return frame.projectionMatrix * frame.viewMatrix * vec4f(world, 0.0, 1.0);
}

/** Unit quad as a 4-vertex triangle strip, so no geometry buffer is needed. */
fn corner(vertex: u32) -> vec2f {
  return vec2f(f32(vertex & 1u), f32(vertex >> 1u));
}
`;

export const GLYPH_SHADER = /* wgsl */ `
${COMMON}

struct Atlas {
  size: vec2f,
  pixelRange: f32,
  effectScale: vec3f, // em -> atlas UV (xy), em -> distance units (z)
}

@group(0) @binding(2) var<storage, read> placements: array<vec2f>;
@group(1) @binding(0) var<uniform> atlas: Atlas;
@group(1) @binding(1) var<storage, read> glyphs: array<vec4f>; // left, top, width, height + layer * step
@group(1) @binding(2) var pages: texture_2d_array<f32>;
@group(1) @binding(3) var pageSampler: sampler;

struct Instance {
  @location(0) rect: vec4f,        // left, top, width, height
  @location(1) color: vec4f,       // linear RGBA
  @location(2) effectColor: vec2u, // outline, shadow
  @location(3) effect: vec4f,      // shadow offset (em), outline width (em), glyph index
  @location(4) placementSlot: u32,
}

struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) uv: vec2f,
  @location(1) inlinePosition: f32,
  @location(2) @interpolate(flat) cell: vec4f,
  @location(3) @interpolate(flat) layer: u32,
  @location(4) @interpolate(flat) color: vec4f,
  @location(5) @interpolate(flat) outlineColor: vec4f,
  @location(6) @interpolate(flat) shadowColor: vec4f,
  @location(7) @interpolate(flat) shadowOffset: vec2f,
  @location(8) @interpolate(flat) outlineWidth: f32,
}

fn toSrgb(c: vec3f) -> vec3f {
  return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308));
}

@vertex
fn vertexMain(@builtin(vertex_index) vertex: u32, in: Instance) -> Varyings {
  const LAYER_STEP = ${MSDF_GLYPH_TABLE_LAYER_STEP.toFixed(1)};
  let entry = glyphs[u32(in.effect.w)];
  let layer = floor(entry.w / LAYER_STEP);
  let size = vec2f(entry.z, entry.w - layer * LAYER_STEP);

  let unit = corner(vertex);
  let origin = in.rect.xy + placements[in.placementSlot];
  var local = origin + unit * in.rect.zw;

  var out: Varyings;
  out.inlinePosition = local.x;
  // The material's wave moves whole glyphs: phase comes from the glyph's centre, not the vertex.
  let phase = (origin.x + in.rect.z * 0.5) / draw.wave.y * TAU + frame.time * draw.wave.z;
  local.y += draw.wave.x * sin(phase);
  out.position = project(local);

  out.cell = vec4f(entry.xy, entry.xy + size) / atlas.size.xyxy;
  out.uv = mix(out.cell.xy, out.cell.zw, unit);
  out.layer = u32(layer);
  out.color = vec4f(toSrgb(in.color.rgb), in.color.a);
  // Effect colors are packed sRGB bytes.
  out.outlineColor = unpack4x8unorm(in.effectColor.x);
  out.shadowColor = unpack4x8unorm(in.effectColor.y);
  out.shadowOffset = in.effect.xy * atlas.effectScale.xy;
  out.outlineWidth = in.effect.z * atlas.effectScale.z;
  return out;
}

fn sampleCell(uv: vec2f, cell: vec4f, layer: u32) -> vec4f {
  let halfTexel = 0.5 / atlas.size;
  // The atlas has no mips, so an explicit level is equivalent and is allowed inside branches.
  return textureSampleLevel(pages, pageSampler, clamp(uv, cell.xy + halfTexel, cell.zw - halfTexel), layer, 0.0);
}

fn coverage(distance: f32, range: f32) -> f32 {
  return saturate(distance * range + 0.5);
}

@fragment
fn fragmentMain(in: Varyings) -> @location(0) vec4f {
  let field = sampleCell(in.uv, in.cell, in.layer);
  // RGB median keeps sharp corners; alpha is a true distance, better for outlines and shadows.
  let fillDistance = max(min(field.r, field.g), min(max(field.r, field.g), field.b)) - 0.5;
  let trueDistance = field.a - 0.5;

  // Screen pixels per unit of distance, so edges stay one pixel wide at any scale or rotation.
  let dx = dpdx(in.uv);
  let dy = dpdy(in.uv);
  let screenTexels = inverseSqrt(max(dx * dx + dy * dy, vec2f(1e-12)));
  let range = max(0.5 * dot(atlas.pixelRange / atlas.size, screenTexels), 1.0);

  let fill = coverage(fillDistance, range);
  var outline = 0.0;
  if (in.outlineWidth > 0.0) {
    outline = max(coverage(trueDistance + in.outlineWidth, range) - fill, 0.0);
  }
  var shadow = 0.0;
  if (in.shadowColor.a > 0.0) {
    let uv = in.uv - in.shadowOffset;
    let inside = step(in.cell.xy, uv) * step(uv, in.cell.zw);
    shadow = coverage(sampleCell(uv, in.cell, in.layer).a - 0.5, range) * inside.x * inside.y;
  }

  let phase = 0.5 + 0.5 * sin(in.inlinePosition / draw.gradient.y * TAU - frame.time * draw.gradient.z);
  let gradient = mix(draw.gradientFrom, draw.gradientTo, phase);
  let fillColor = mix(in.color.rgb, gradient, draw.gradient.x);

  // Premultiplied: fill, then outline, then the shadow behind both.
  let glyph = vec4f(fillColor, 1.0) * in.color.a * fill
    + vec4f(in.outlineColor.rgb, 1.0) * in.outlineColor.a * outline;
  return glyph + vec4f(in.shadowColor.rgb, 1.0) * in.shadowColor.a * shadow * (1.0 - glyph.a);
}
`;

export const DECORATION_SHADER = /* wgsl */ `
${COMMON}

struct Varyings {
  @builtin(position) position: vec4f,
  @location(0) @interpolate(flat) color: vec4f,
}

@vertex
fn vertexMain(
  @builtin(vertex_index) vertex: u32,
  @location(0) rect: vec4f,
  @location(1) packed: vec2u, // sRGB color, style flags
) -> Varyings {
  return Varyings(project(rect.xy + corner(vertex) * rect.zw), unpack4x8unorm(packed.x));
}

@fragment
fn fragmentMain(in: Varyings) -> @location(0) vec4f {
  return vec4f(in.color.rgb * in.color.a, in.color.a);
}
`;
