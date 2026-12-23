struct Camera {
    viewMatrix: mat4x4f,
    projectionMatrix: mat4x4f,
}

struct RectInstance {
    modelMatrix: mat4x4f,
    size: vec2f,
    radii: vec4f,
    fill: vec4f,
}

struct VertexIn {
    @location(0) corner: vec2f,
    @builtin(instance_index) rectIndex: u32,
}

struct VertexOut {
    @builtin(position) position: vec4f,
    @location(0) fromCenter: vec2f,
    @location(1) @interpolate(flat) halfSize: vec2f,
    @location(2) @interpolate(flat) radii: vec4f,
    @location(3) @interpolate(flat) fill: vec4f,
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
    out.fromCenter = local - rect.size / 2.0;
    out.halfSize = abs(rect.size) / 2.0;
    out.radii = rect.radii;
    out.fill = rect.fill;
    return out;
}

fn cornerRadius(p: vec2f, radii: vec4f) -> f32 {
    let left = select(radii.w, radii.x, p.y > 0.0);
    let right = select(radii.z, radii.y, p.y > 0.0);
    return select(left, right, p.x > 0.0);
}

fn roundedRectDistance(p: vec2f, halfSize: vec2f, radius: f32) -> f32 {
    let q = abs(p) - halfSize + radius;
    return length(max(q, vec2f(0.0))) + min(max(q.x, q.y), 0.0) - radius;
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
    let radius = cornerRadius(in.fromCenter, in.radii);
    let edgeDistance = roundedRectDistance(in.fromCenter, in.halfSize, radius);
    let coverage = clamp(0.5 - edgeDistance / fwidth(edgeDistance), 0.0, 1.0);

    let alpha = in.fill.a * coverage;
    if alpha <= 0.0 {
        discard;
    }

    return vec4f(in.fill.rgb * alpha, alpha);
}
