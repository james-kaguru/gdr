struct Camera {
    viewMatrix: mat4x4f,
    projectionMatrix: mat4x4f,
}

struct Shape {
    modelMatrix: mat4x4f,
    fill: vec4f,
}

@group(0) @binding(0)
var<uniform> camera: Camera;

@group(1) @binding(0)
var<uniform> shape: Shape;

@vertex
fn vertexMain(@location(0) position: vec2f) -> @builtin(position) vec4f {
    return camera.projectionMatrix * camera.viewMatrix * shape.modelMatrix * vec4f(position, 0.0, 1.0);
}

@fragment
fn fragmentMain() -> @location(0) vec4f {
    return vec4f(shape.fill.rgb * shape.fill.a, shape.fill.a);
}
