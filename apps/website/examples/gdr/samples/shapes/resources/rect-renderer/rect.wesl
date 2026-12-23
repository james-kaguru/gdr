struct Camera {
    viewMatrix: mat4x4f,
    projectionMatrix: mat4x4f,
}

struct RectInstance {
    modelMatrix: mat4x4f,
    size: vec2f,
    fill: vec4f,
}

struct VertexIn {
    @location(0) corner: vec2f,
    @builtin(instance_index) rectIndex: u32,
}

struct VertexOut {
    @builtin(position) position: vec4f,
    @location(0) @interpolate(flat) fill: vec4f,
}

@group(0) @binding(0)
var<uniform> camera: Camera;

@group(1) @binding(0)
var<storage, read> rects: array<RectInstance>;

@vertex
fn vertexMain(in: VertexIn) -> VertexOut {
    let rect = rects[in.rectIndex];
    let local = in.corner * rect.size;

    var out: VertexOut;
    out.position = camera.projectionMatrix * camera.viewMatrix * rect.modelMatrix * vec4f(local, 0.0, 1.0);
    out.fill = rect.fill;
    return out;
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
    if in.fill.a <= 0.0 {
        discard;
    }

    return vec4f(in.fill.rgb * in.fill.a, in.fill.a);
}
