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
    lineJoin: u32,
    lineCap: u32,
}

struct VertexIn {
    @location(0) position: vec2f,
    @location(1) previous: vec2f,
    @location(2) next: vec2f,
    @location(3) kind: u32,
    @location(4) value: f32,
}

@group(0) @binding(0)
var<uniform> camera: Camera;

@group(1) @binding(0)
var<uniform> shape: Shape;

const MITER_LIMIT = 10.0;
const REVERSAL_THRESHOLD = 0.0001;

const KIND_SEGMENT_END = 0u;
const KIND_SEGMENT_START = 1u;
const KIND_FAN_CENTER = 2u;
const KIND_JOIN = 3u;

const JOIN_ROUND = 1u;
const JOIN_BEVEL = 2u;

const CAP_ROUND = 1u;
const CAP_SQUARE = 2u;

fn toWorld(position: vec2f) -> vec2f {
    return (shape.modelMatrix * vec4f(position, 0.0, 1.0)).xy;
}

fn leftOf(direction: vec2f) -> vec2f {
    return vec2f(-direction.y, direction.x);
}

fn rotate(v: vec2f, angle: f32) -> vec2f {
    return v * cos(angle) + leftOf(v) * sin(angle);
}

fn joinOffset(start: vec2f, end: vec2f, miter: vec2f, turn: f32, t: f32) -> vec2f {
    if shape.lineJoin == JOIN_ROUND {
        return rotate(start, turn * t);
    }
    if shape.lineJoin == JOIN_BEVEL || dot(miter, miter) > MITER_LIMIT * MITER_LIMIT {
        return mix(start, end, t);
    }
    if t < 0.5 {
        return mix(start, miter, t * 2.0);
    }
    return mix(miter, end, t * 2.0 - 1.0);
}

fn capOffset(start: vec2f, end: vec2f, outward: vec2f, turn: f32, t: f32) -> vec2f {
    if shape.lineCap == CAP_ROUND {
        return rotate(start, turn * t);
    }
    if shape.lineCap == CAP_SQUARE {
        let across = clamp(t * 2.0 - 0.5, 0.0, 1.0);
        let out = min(1.0, 4.0 * min(t, 1.0 - t));
        return mix(start, end, across) + outward * out;
    }
    return mix(start, end, t);
}

fn lineOffset(in: VertexIn, previous: vec2f, position: vec2f, next: vec2f, halfWidth: f32) -> vec2f {
    let incoming = position - previous;
    let outgoing = next - position;
    let directionIn = normalize(incoming);
    let directionOut = normalize(outgoing);
    let normalIn = leftOf(directionIn);
    let normalOut = leftOf(directionOut);

    let cosTurn = dot(directionIn, directionOut);
    let sinTurn = dot(normalIn, directionOut);
    let turn = atan2(sinTurn, cosTurn);
    let outerSide = select(1.0, -1.0, turn > 0.0);
    let miter = (normalIn + normalOut) / max(1.0 + cosTurn, REVERSAL_THRESHOLD);

    let shortest = min(length(incoming), length(outgoing));
    let isReversal = 1.0 + cosTurn < REVERSAL_THRESHOLD;
    let innerFits = !isReversal && halfWidth * abs(sinTurn) < (1.0 + cosTurn) * shortest / 2.0;

    if in.kind == KIND_SEGMENT_END || in.kind == KIND_SEGMENT_START {
        if innerFits && in.value != outerSide {
            return miter * in.value;
        }
        return select(normalOut, normalIn, in.kind == KIND_SEGMENT_END) * in.value;
    }

    if in.kind == KIND_FAN_CENTER {
        return select(vec2f(0.0), miter * -outerSide, innerFits);
    }

    let start = normalIn * outerSide;
    let end = normalOut * outerSide;

    if in.value == 0.0 {
        return start;
    }
    if in.value == 1.0 {
        return end;
    }
    if in.kind == KIND_JOIN {
        return joinOffset(start, end, miter * outerSide, turn, in.value);
    }
    return capOffset(start, end, directionIn, turn, in.value);
}

@vertex
fn vertexMain(in: VertexIn) -> @builtin(position) vec4f {
    var world: vec2f;
    if shape.pixelStroke == 1u {
        let halfWidth = shape.strokeWidth * camera.pixelSize / 2.0;
        let position = toWorld(in.position);
        world = position + halfWidth * lineOffset(in, toWorld(in.previous), position, toWorld(in.next), halfWidth);
    } else {
        let halfWidth = shape.strokeWidth / 2.0;
        world = toWorld(in.position + halfWidth * lineOffset(in, in.previous, in.position, in.next, halfWidth));
    }

    return camera.projectionMatrix * camera.viewMatrix * vec4f(world, 0.0, 1.0);
}

@fragment
fn fragmentMain() -> @location(0) vec4f {
    return vec4f(shape.stroke.rgb * shape.stroke.a, shape.stroke.a);
}
