import { type AlignedArray, type AlignedVec, gpu, type Vec4 } from "gdr";
import { ImprovedNoise } from "three/addons/math/ImprovedNoise.js";

const DOTS_PER_SIDE = 400;
export const DOT_COUNT = DOTS_PER_SIDE ** 2;

// Each layer of noise is twice as detailed as the one before and half as high.
const NOISE_LAYERS = 4;
// How close together the hills of the first layer are.
const NOISE_FREQUENCY = 0.15;
// How high the first layer is, in world units.
const NOISE_HEIGHT = 3;

// The Dot struct in the shaders: xyz is `center` and w is `baseHeight`. It has the
// same bytes as a vec4f, which is much faster to fill than a struct.
export type DotsData = AlignedArray<AlignedVec<Vec4>>;

// A square grid around the origin with hills. The compute pass adds the wave.
export function createDots(width: number): DotsData {
	const dot = gpu.vec4f();
	const dots = gpu.array(dot, DOT_COUNT);
	const toPosition = (step: number) =>
		(step / (DOTS_PER_SIDE - 1) - 0.5) * width;

	for (let index = 0; index < DOT_COUNT; index++) {
		const x = toPosition(index % DOTS_PER_SIDE);
		const z = toPosition(Math.floor(index / DOTS_PER_SIDE));
		const baseHeight = getHillHeight(x, z);

		dot.set([x, baseHeight, z, baseHeight]);
		dots.set({ index, value: dot });
	}

	return dots;
}

const perlin = new ImprovedNoise();

function getHillHeight(x: number, z: number) {
	let height = 0;
	let frequency = NOISE_FREQUENCY;
	let layerHeight = NOISE_HEIGHT;

	for (let layer = 0; layer < NOISE_LAYERS; layer++) {
		// The noise is 3D, so every layer takes a different slice of it. Whole
		// numbers would give flatter slices.
		height +=
			perlin.noise(x * frequency, layer * 10 + 0.5, z * frequency) *
			layerHeight;

		frequency *= 2;
		layerHeight /= 2;
	}

	return height;
}
