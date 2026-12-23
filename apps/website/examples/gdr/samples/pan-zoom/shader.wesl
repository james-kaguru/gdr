struct Camera {
  viewMatrix: mat4x4f,
  projectionMatrix: mat4x4f,
}

struct VertexIn {
  // From -0.5 to 0.5, the same square for every rectangle.
  @location(0) corner: vec2f,
  // Per rectangle, in world units.
  @location(1) center: vec2f,
  @location(2) size: vec2f,
  @location(3) color: vec3f,
}

struct VertexOut {
  @builtin(position) pos: vec4f,
  @location(0) color: vec3f,
}

@group(0) @binding(0) var<uniform> camera: Camera;

@vertex
fn vertexMain(in: VertexIn) -> VertexOut {
  let world = in.center + in.corner * in.size;

  var out: VertexOut;
  out.pos = camera.projectionMatrix * camera.viewMatrix * vec4f(world, 0.0, 1.0);
  out.color = in.color;
  return out;
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
  return vec4f(in.color, 1.0);
}
