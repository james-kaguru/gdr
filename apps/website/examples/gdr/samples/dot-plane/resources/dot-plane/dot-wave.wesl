override WORKGROUP_SIZE: u32;

// How far each of the two waves moves the dots up and down, in world units.
const HEIGHT = 0.25;
// How close together the waves are.
const FREQUENCY = 1.2;
const SPEED = 2.0;

struct Wave {
    time: f32,
}

// Written by the compute pass, then read by the vertex shader.
struct Dot {
    center: vec3f,
    // The height of the hills under the wave. It never changes.
    baseHeight: f32,
}

@group(0) @binding(0)
var<uniform> wave: Wave;

@group(0) @binding(1)
var<storage, read_write> dots: array<Dot>;

@compute @workgroup_size(WORKGROUP_SIZE)
fn computeMain(@builtin(global_invocation_id) globalInvocationId: vec3u) {
    let index = globalInvocationId.x;

    if index >= arrayLength(&dots) {
        return;
    }

    let dotData = dots[index];
    let center = dotData.center;
    let time = wave.time * SPEED;

    // One wave along x and a slower one along z. Added together they make a
    // choppy surface.
    let waveHeight = (sin(center.x * FREQUENCY - time) + sin(center.z * FREQUENCY - time * 0.7)) * HEIGHT;

    // Only y changes, so x and z always hold the place of the dot in the grid.
    dots[index].center.y = dotData.baseHeight + waveHeight;
}
