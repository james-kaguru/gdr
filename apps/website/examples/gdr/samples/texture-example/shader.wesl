struct VertexOut {
  @builtin(position) pos: vec4f,
  @location(0) uv: vec2f,
}

@group(0) @binding(0) var sam: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;

@vertex
fn vertexMain(@location(0) pos: vec2f, @location(1) uv: vec2f) -> VertexOut {
  var out: VertexOut;
  // Depth 0, the near end, so the depth test every gdr pipeline has always passes.
  out.pos = vec4f(pos, 0.0, 1.0);
  out.uv = uv;
  return out;
}

@fragment
fn fragmentMain(@location(0) uv: vec2f) -> @location(0) vec4f {
  return textureSample(tex, sam, uv);
}
