export type LoopCallback = (delta: number, elapsed: number) => void;

export class AnimationLoop {
	readonly callback: LoopCallback;

	running = false;
	elapsed = 0;

	#rafId: number | null = null;
	#last = 0;

	constructor(callback: LoopCallback) {
		this.callback = callback;
		this.tick = this.tick.bind(this);
	}

	start(): this {
		if (this.running) return this;
		this.running = true;
		this.#last = performance.now();
		this.#rafId = requestAnimationFrame(this.tick);
		return this;
	}

	stop(): this {
		if (!this.running) return this;
		this.running = false;
		if (this.#rafId !== null) cancelAnimationFrame(this.#rafId);
		this.#rafId = null;
		return this;
	}

	toggle(): this {
		return this.running ? this.stop() : this.start();
	}

	private tick(now: number): void {
		this.#rafId = requestAnimationFrame(this.tick);

		const dt = now - this.#last;
		this.#last = now;
		this.elapsed += dt;

		this.callback(dt / 1000, this.elapsed / 1000);
	}
}
