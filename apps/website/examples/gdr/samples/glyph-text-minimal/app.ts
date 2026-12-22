import { glyph, msdf } from "@pmndrs/glyph";
import { defineWebGPUConfig, type TextMaterial } from "./webgpu";

const BACKGROUND = [0.063, 0.071, 0.102, 1];

export interface AppElements {
	canvas: HTMLCanvasElement;
	/** Has the fields `text`, `size` and `align`, which style the paragraph. */
	controls: HTMLFormElement;
	stats: HTMLOutputElement;
}

/**
 * Text drawn by the WebGPU renderer in ./webgpu, on a plain WebGPU device.
 * Nothing here comes from gdr.
 */
export default class App {
	private destroyed = false;
	private cleanups: (() => void)[] = [];

	async init({ canvas, controls, stats }: AppElements) {
		const adapter = await navigator.gpu?.requestAdapter();
		if (this.destroyed) return;
		if (!adapter) {
			stats.value = "This example needs a browser with WebGPU.";
			return;
		}

		const device = await adapter.requestDevice();
		this.cleanups.push(() => device.destroy());
		// Destroyed while waiting: destroy() already ran, so clean up what came
		// after it.
		if (this.destroyed) return this.destroy();

		// Start the Wasm engine that shapes the text, and load the font. The font
		// was baked ahead of time: its glyphs are already in an MSDF atlas.
		await glyph.init();
		const inter = await glyph
			.fontFace("/fonts/inter-latin.font.glb", { format: msdf })
			.load();
		if (this.destroyed) return this.destroy();

		const context = canvas.getContext("webgpu")!;
		const format = navigator.gpu.getPreferredCanvasFormat();
		context.configure({ device, format, alphaMode: "opaque" });

		// A handle owns the texts and our renderer. Its name must be unique on the
		// page until the handle is disposed.
		const text = glyph.handle(
			"glyph-text-minimal",
			defineWebGPUConfig({ device, format }),
		);
		this.cleanups.push(() => text.dispose());

		const animate = !matchMedia("(prefers-reduced-motion: reduce)").matches;

		const titleMaterial: TextMaterial = {
			gradient: {
				from: [0.45, 0.72, 1],
				to: [1, 0.5, 0.75],
				period: 520,
				speed: animate ? 1.2 : 0,
			},
			...(animate && { wave: { amplitude: 5, wavelength: 360, speed: 2.4 } }),
		};
		const title = text.createText({
			font: inter,
			text: "Hello, Glyph",
			material: titleMaterial,
		});

		const subtitleText = "Shaped in Wasm, drawn by our own WebGPU renderer";
		const own = subtitleText.indexOf("our own");
		const subtitle = text.createText({
			font: inter,
			text: {
				text: subtitleText,
				spans: [
					{
						start: own,
						end: own + "our own".length,
						style: { color: "#ffd479", decoration: { underline: true } },
					},
				],
			},
		});

		const body = text.createText({ font: inter, text: "" });

		const badge = text.createText({
			font: inter,
			text: "AVATAR To. & co.",
			style: {
				fontSize: 40,
				color: "#10121a",
				outline: { color: "#7ee0c3", width: 2 },
				shadow: { color: "#7ee0c366", offset: [3, 3] },
			},
			// Its transform places the centre, and scale pulses around it.
			constraints: { anchor: { x: "center", y: "middle" } },
		});

		const layout = () => {
			const { clientWidth: width, clientHeight: height } = canvas;
			canvas.width = Math.max(1, Math.round(width * devicePixelRatio));
			canvas.height = Math.max(1, Math.round(height * devicePixelRatio));

			const margin = Math.max(20, width * 0.06);
			const column = Math.max(1, Math.min(760, width - margin * 2));
			const wrap = { width: { mode: "exact", size: column } } as const;
			const fields = new FormData(controls);

			title.update({
				style: { fontSize: Math.min(104, column / 6), lineHeight: 1.1 },
			});
			subtitle.update({
				style: { fontSize: 22, lineHeight: 1.35, color: "#c9cede" },
				constraints: wrap,
			});
			body.update({
				text: String(fields.get("text")),
				style: {
					fontSize: Number(fields.get("size")),
					lineHeight: 1.5,
					color: "#eef1fa",
				},
				layout: {
					align: fields.get("align") as "start" | "center" | "end" | "justify",
				},
				constraints: wrap,
			});

			// measure() answers right away, so texts can be stacked without waiting
			// for a frame.
			let y = 40;
			for (const [item, gap] of [
				[title, 16],
				[subtitle, 32],
				[body, 48],
			] as const) {
				Object.assign(item.transform, { x: margin, y });
				y += item.measure().height + gap;
			}
			Object.assign(badge.transform, {
				x: margin + column / 2,
				y: y + badge.measure().height / 2,
			});
		};

		let frameId = 0;

		const frame = (now: number) => {
			const time = now / 1000;
			// Transforms are uniforms: no reshaping, and the edges stay sharp.
			badge.transform.scale = animate ? 1 + 0.15 * Math.sin(time) : 1;

			// Hands pending text changes to the renderer. Must come before encoding,
			// because it can replace buffers.
			glyph.shape();

			const encoder = device.createCommandEncoder();
			const pass = encoder.beginRenderPass({
				colorAttachments: [
					{
						view: context.getCurrentTexture().createView(),
						clearValue: BACKGROUND,
						loadOp: "clear",
						storeOp: "store",
					},
				],
			});
			text.draw(pass, {
				width: canvas.clientWidth,
				height: canvas.clientHeight,
				time,
			});
			pass.end();
			device.queue.submit([encoder.finish()]);

			const { draws, instances } = text.stats();
			const label = `${instances} instances in ${draws} draw calls`;
			if (stats.value !== label) stats.value = label;

			frameId = requestAnimationFrame(frame);
		};

		const resizeObserver = new ResizeObserver(layout);
		resizeObserver.observe(canvas);
		controls.addEventListener("input", layout);
		layout();
		frameId = requestAnimationFrame(frame);

		this.cleanups.push(() => {
			cancelAnimationFrame(frameId);
			resizeObserver.disconnect();
			controls.removeEventListener("input", layout);
		});
	}

	destroy() {
		this.destroyed = true;
		// Newest first: stop the loop, then dispose the text, then the device.
		for (const cleanup of this.cleanups.splice(0).reverse()) cleanup();
	}
}
