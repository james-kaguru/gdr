struct Camera {
    viewMatrix: mat4x4f,
    projectionMatrix: mat4x4f,
    pixelSize: f32,
}

struct Shape {
    modelMatrix: mat4x4f,
    stroke: vec4f,
    strokeWidth: f32,
    pixelStroke: u32,
}

struct VertexIn {
    @location(0) position: vec2f,
    @location(1) previous: vec2f,
    @location(2) next: vec2f,
    @location(3) side: f32,
}

@group(0) @binding(0)
var<uniform> camera: Camera;

@group(1) @binding(0)
var<uniform> shape: Shape;

const MITER_LIMIT = 10.0;

fn toWorld(position: vec2f) -> vec2f {
    return (shape.modelMatrix * vec4f(position, 0.0, 1.0)).xy;
}

fn segmentNormal(start: vec2f, end: vec2f) -> vec2f {
    let direction = end - start;
    let size = length(direction);
    if size == 0.0 {
        return vec2f(0.0);
    }
    return vec2f(-direction.y, direction.x) / size;
}

fn miterOffset(previous: vec2f, position: vec2f, next: vec2f) -> vec2f {
    let normalIn = segmentNormal(previous, position);
    let normalOut = segmentNormal(position, next);
    let minimum = 2.0 / (MITER_LIMIT * MITER_LIMIT);
    return (normalIn + normalOut) / max(1.0 + dot(normalIn, normalOut), minimum);
}

@vertex
fn vertexMain(in: VertexIn) -> @builtin(position) vec4f {
    let halfWidth = in.side * shape.strokeWidth / 2.0;

    var world: vec2f;
    if shape.pixelStroke == 1u {
        let position = toWorld(in.position);
        let offset = miterOffset(toWorld(in.previous), position, toWorld(in.next));
        world = position + offset * halfWidth * camera.pixelSize;
    } else {
        let offset = miterOffset(in.previous, in.position, in.next);
        world = toWorld(in.position + offset * halfWidth);
    }

    return camera.projectionMatrix * camera.viewMatrix * vec4f(world, 0.0, 1.0);
}

@fragment
fn fragmentMain() -> @location(0) vec4f {
    return vec4f(shape.stroke.rgb * shape.stroke.a, shape.stroke.a);
}
