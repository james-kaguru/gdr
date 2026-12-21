import * as THREE from "three/webgpu";

export class TimeLoop {
	duration = 5;

	constructor(duration: number) {
		this.duration = duration;
	}

	update(time: number) {
		const t = THREE.MathUtils.clamp(
			(time % this.duration) / this.duration,
			0,
			1,
		);

		return t;
	}
}
