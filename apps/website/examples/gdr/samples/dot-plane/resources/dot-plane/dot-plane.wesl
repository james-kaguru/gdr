// Camera matrices, the same for every object in the frame.
struct Frame {
    viewMatrix: mat4x4f,
    projectionMatrix: mat4x4f,
}

// Set per object.
struct Object {
    modelMatrix: mat4x4f,
    color: vec3f,
}

// Written by the compute pass in dot-wave.wesl.
struct Dot {
    center: vec3f,
    // The height of the hills under the wave.
    baseHeight: f32,
}

struct VertexIn {
    // From -1 to 1, with the dot in the middle.
    @location(0) corner: vec2f,
    @builtin(instance_index) dotIndex: u32,
}

struct VertexOut {
    @builtin(position) position: vec4f,
    // Runs the fragment shader for every sample instead of every pixel. The discard
    // needs it, MSAA by itself only smooths the edges of triangles.
    @location(0) @interpolate(perspective, sample) corner: vec2f,
}

@group(0) @binding(0)
var<uniform> frame: Frame;

@group(1) @binding(0)
var<uniform> object: Object;

@group(1) @binding(1)
var<storage, read> dots: array<Dot>;

// How wide a dot is, in world units.
override SIZE: f32;

@vertex
fn vertexMain(in: VertexIn) -> VertexOut {
    var out: VertexOut;

    let viewCenter = frame.viewMatrix * object.modelMatrix * vec4f(dots[in.dotIndex].center, 1.0);

    // In view space, x is always right and y always up on screen. Moving the corners
    // there makes the dot face the camera.
    let viewPosition = viewCenter + vec4f(in.corner * SIZE / 2.0, 0.0, 0.0);

    out.position = frame.projectionMatrix * viewPosition;
    out.corner = in.corner;

    return out;
}

@fragment
fn fragmentMain(in: VertexOut) -> @location(0) vec4f {
    // Cut the square down to a circle.
    if length(in.corner) > 1.0 {
        discard;
    }

    return vec4f(object.color, 1.0);
}
