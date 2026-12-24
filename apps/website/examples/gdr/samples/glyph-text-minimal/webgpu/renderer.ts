/**
 * The custom renderer.
 *
 * `decode()` receives an incremental update from glyph (buffer patches plus an ordered display list) and stages
 * it. `commit()` applies it to the GPU. `draw()` encodes the retained draws into the caller's render pass and never enters the Wasm engine.
 */
import type {
	CommandBufferView,
	GlyphRenderer,
	PreparedRendererCommit,
} from "@pmndrs/glyph";
import type { Atlas } from "./atlas.ts";
import type {
	Bindings,
	BufferBinding,
	DrawTransform,
	TextMaterial,
} from "./bindings.ts";
import { DECORATION_INPUTS, GLYPH_INPUTS, type VertexInputs } from "./codec.ts";
import { DECORATION_SHADER, GLYPH_SHADER } from "./shaders.ts";

/** A CPU copy of one engine buffer, plus the GPU buffer mirroring it. */
interface RetainedBuffer {
	readonly bytes: Uint8Array<ArrayBuffer>;
	gpu: GPUBuffer | undefined;
	/** Byte range written since the last upload. */
	dirtyStart: number;
	dirtyEnd: number;
}

/** One contiguous run of instances sharing an atlas, transform and material. */
interface Span {
	/** Undefined for decorations such as underlines, which are plain rectangles. */
	readonly atlas: Atlas | undefined;
	readonly buffers: readonly BufferBinding[];
	readonly transform: DrawTransform;
	readonly material: TextMaterial | undefined;
	readonly start: number;
	readonly count: number;
}

interface Draw extends Span {
	/** In the slot order of the pipeline's vertex inputs. */
	readonly vertexBuffers: readonly GPUBuffer[];
}

export interface DrawOptions {
	/** The camera's matrices, 16 floats each, column by column. */
	readonly viewMatrix: ArrayLike<number>;
	readonly projectionMatrix: ArrayLike<number>;
	/** Seconds. Drives material animation. */
	readonly time?: number;
}

/** Bytes of the WGSL `Frame` struct: two matrices, the time, and padding up to a multiple of 16. */
const FRAME_BYTES = 144;
/** Bytes of the WGSL `Draw` struct. */
const DRAW_BYTES = 96;

export class WebGPUTextRenderer implements GlyphRenderer<Bindings, void> {
	readonly #device: GPUDevice;
	readonly #glyphPipeline: GPURenderPipeline;
	readonly #decorationPipeline: GPURenderPipeline;
	readonly #frameLayout: GPUBindGroupLayout;
	readonly #frameBuffer: GPUBuffer;
	/** Bound while no text has published a placement table yet. */
	readonly #emptyPlacements: GPUBuffer;
	/** Distance between draw records; dynamic offsets must respect the device's alignment. */
	readonly #drawStride: number;
	#drawBuffer: GPUBuffer | undefined;
	#placements: GPUBuffer | undefined;
	#frameGroup: GPUBindGroup | undefined;
	#buffers = new Map<BufferBinding, RetainedBuffer>();
	#draws: readonly Draw[] = [];
	#disposed = false;

	constructor(
		device: GPUDevice,
		format: GPUTextureFormat,
		atlasLayout: GPUBindGroupLayout,
	) {
		this.#device = device;
		const alignment = device.limits.minUniformBufferOffsetAlignment;
		this.#drawStride = Math.ceil(DRAW_BYTES / alignment) * alignment;
		this.#frameLayout = device.createBindGroupLayout({
			label: "text frame",
			entries: [
				{
					binding: 0,
					visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
					buffer: { type: "uniform" },
				},
				{
					binding: 1,
					visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
					buffer: {
						type: "uniform",
						hasDynamicOffset: true,
						minBindingSize: DRAW_BYTES,
					},
				},
				{
					binding: 2,
					visibility: GPUShaderStage.VERTEX,
					buffer: { type: "read-only-storage" },
				},
			],
		});
		this.#glyphPipeline = createPipeline(
			device,
			"glyphs",
			GLYPH_SHADER,
			GLYPH_INPUTS,
			format,
			[this.#frameLayout, atlasLayout],
		);
		this.#decorationPipeline = createPipeline(
			device,
			"decorations",
			DECORATION_SHADER,
			DECORATION_INPUTS,
			format,
			[this.#frameLayout],
		);
		this.#frameBuffer = device.createBuffer({
			size: FRAME_BYTES,
			usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
		});
		this.#emptyPlacements = device.createBuffer({
			size: 16,
			usage: GPUBufferUsage.STORAGE,
		});
	}

	get stats(): { draws: number; instances: number } {
		return {
			draws: this.#draws.length,
			instances: this.#draws.reduce((sum, draw) => sum + draw.count, 0),
		};
	}

	/** The view is only valid during this call, so everything kept from it is copied. */
	decode(view: CommandBufferView<Bindings>): PreparedRendererCommit<void> {
		const buffers = new Map(this.#buffers);
		const writes: (() => void)[] = [];

		for (const update of view.updates.buffers) {
			const previous = buffers.get(update.buffer);
			if (previous?.bytes.byteLength === update.byteLength) continue;
			const bytes = new Uint8Array(update.byteLength);
			if (previous !== undefined)
				bytes.set(previous.bytes.subarray(0, bytes.byteLength));
			buffers.set(update.buffer, {
				bytes,
				gpu: undefined,
				dirtyStart: 0,
				dirtyEnd: bytes.byteLength,
			});
		}

		const find = (binding: BufferBinding): RetainedBuffer => {
			const buffer = buffers.get(binding);
			if (buffer === undefined)
				throw new Error("Patch refers to an unknown buffer");
			return buffer;
		};
		for (const patch of view.updates.patches) {
			if (patch.kind === "write") {
				const target = find(patch.buffer);
				const offset = patch.destinationOffset;
				const payload = patch.payload.slice();
				writes.push(() => {
					target.bytes.set(payload, offset);
					markDirty(target, offset, payload.byteLength);
				});
			} else if (patch.kind === "fill") {
				const target = find(patch.buffer);
				const { destinationOffset: offset, byteLength, value } = patch;
				writes.push(() => {
					const words = new DataView(target.bytes.buffer, offset, byteLength);
					for (let at = 0; at < byteLength; at += 4)
						words.setUint32(at, value, true);
					markDirty(target, offset, byteLength);
				});
			} else if (patch.kind === "copy") {
				const source = find(patch.source);
				const target = find(patch.destination);
				const { sourceOffset, destinationOffset: offset, byteLength } = patch;
				writes.push(() => {
					// TypedArray.set handles overlapping ranges of the same buffer.
					target.bytes.set(
						source.bytes.subarray(sourceOffset, sourceOffset + byteLength),
						offset,
					);
					markDirty(target, offset, byteLength);
				});
			}
			// 'allocate-or-resize' and 'retire' are covered by the buffer and retirement lists.
		}

		for (const retirement of view.updates.retirements) {
			if (retirement.kind === "buffer") buffers.delete(retirement.buffer);
		}

		const spans =
			view.displayList.kind === "replace"
				? readSpans(view.displayList.value.children)
				: this.#draws;
		// A resized buffer gets a new GPU buffer, so draws pointing at the old one must be rebuilt.
		const stale =
			spans !== this.#draws ||
			spans.some((span) =>
				span.buffers.some(
					(binding) => buffers.get(binding) !== this.#buffers.get(binding),
				),
			);

		return {
			result: undefined,
			commit: () => {
				for (const write of writes) write();
				for (const [binding, buffer] of buffers) this.#upload(binding, buffer);
				for (const [binding, previous] of this.#buffers) {
					if (buffers.get(binding) !== previous) previous.gpu?.destroy();
				}
				this.#buffers = buffers;
				if (stale) {
					this.#draws = spans.map((span) => ({
						...span,
						vertexBuffers: this.#vertexBuffers(span),
					}));
				}
			},
			// Nothing touches the GPU or accepted state before commit, so there is nothing to undo.
			discard: () => {},
		};
	}

	/** Transforms are read at draw time, so there is nothing to synchronise. */
	syncTransforms(): void {}

	/**
	 * Encodes all text into the caller's render pass. Call `glyph.shape()` before encoding, not between encoding and
	 * submitting, because it may replace buffers. Draw a root once per submission: its uniforms are written once.
	 */
	draw(
		pass: GPURenderPassEncoder,
		{ viewMatrix, projectionMatrix, time = 0 }: DrawOptions,
	): void {
		if (this.#disposed) throw new Error("Renderer is disposed");
		if (this.#draws.length === 0) return;
		const frame = new Float32Array(FRAME_BYTES / 4);
		frame.set(viewMatrix, 0);
		frame.set(projectionMatrix, 16);
		frame[32] = time;
		this.#device.queue.writeBuffer(this.#frameBuffer, 0, frame);
		const frameGroup = this.#writeDraws();

		let pipeline: GPURenderPipeline | undefined;
		// The display list is already in paint order.
		for (const [index, draw] of this.#draws.entries()) {
			const next =
				draw.atlas === undefined
					? this.#decorationPipeline
					: this.#glyphPipeline;
			if (next !== pipeline) {
				pipeline = next;
				pass.setPipeline(pipeline);
			}
			pass.setBindGroup(0, frameGroup, [index * this.#drawStride]);
			if (draw.atlas !== undefined) pass.setBindGroup(1, draw.atlas.bindGroup);
			for (const [slot, buffer] of draw.vertexBuffers.entries())
				pass.setVertexBuffer(slot, buffer);
			pass.draw(4, draw.count, 0, draw.start);
		}
	}

	dispose(): void {
		if (this.#disposed) return;
		this.#disposed = true;
		for (const buffer of this.#buffers.values()) buffer.gpu?.destroy();
		this.#buffers.clear();
		this.#draws = [];
		this.#frameGroup = undefined;
		this.#frameBuffer.destroy();
		this.#drawBuffer?.destroy();
		this.#emptyPlacements.destroy();
	}

	/** Uploads every draw's transform and material, and returns the group that binds them. */
	#writeDraws(): GPUBindGroup {
		const device = this.#device;
		const size = this.#draws.length * this.#drawStride;
		if (this.#drawBuffer === undefined || this.#drawBuffer.size < size) {
			this.#drawBuffer?.destroy();
			this.#drawBuffer = device.createBuffer({
				label: "text draws",
				size: size * 2,
				usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
			});
			this.#frameGroup = undefined;
		}
		const records = new Float32Array(size / 4);
		for (const [index, draw] of this.#draws.entries()) {
			writeDraw(
				records.subarray((index * this.#drawStride) / 4),
				draw.transform,
				draw.material,
			);
		}
		device.queue.writeBuffer(this.#drawBuffer, 0, records);

		this.#frameGroup ??= device.createBindGroup({
			label: "text frame",
			layout: this.#frameLayout,
			entries: [
				{ binding: 0, resource: { buffer: this.#frameBuffer } },
				{
					binding: 1,
					resource: { buffer: this.#drawBuffer, size: DRAW_BYTES },
				},
				{
					binding: 2,
					resource: { buffer: this.#placements ?? this.#emptyPlacements },
				},
			],
		});
		return this.#frameGroup;
	}

	#upload(binding: BufferBinding, buffer: RetainedBuffer): void {
		const { dirtyStart, dirtyEnd } = buffer;
		if (dirtyStart >= dirtyEnd) return;
		if (buffer.gpu === undefined) {
			const isPlacement = binding.input.declaration.kind === "placement";
			buffer.gpu = this.#device.createBuffer({
				size: Math.max(16, buffer.bytes.byteLength),
				usage:
					(isPlacement ? GPUBufferUsage.STORAGE : GPUBufferUsage.VERTEX) |
					GPUBufferUsage.COPY_DST,
			});
			if (isPlacement) {
				this.#placements = buffer.gpu;
				this.#frameGroup = undefined;
			}
		}
		// The codec's `updateAlignment` of 4 keeps patches on the boundary writeBuffer requires.
		this.#device.queue.writeBuffer(
			buffer.gpu,
			dirtyStart,
			buffer.bytes,
			dirtyStart,
			dirtyEnd - dirtyStart,
		);
		buffer.dirtyStart = Infinity;
		buffer.dirtyEnd = 0;
	}

	#vertexBuffers(span: Span): readonly GPUBuffer[] {
		const byId = new Map<number, GPUBuffer | undefined>();
		for (const binding of span.buffers) {
			const { declaration } = binding.input;
			if (declaration.kind === "codec")
				byId.set(declaration.value.id, this.#buffers.get(binding)?.gpu);
		}
		return (span.atlas === undefined ? DECORATION_INPUTS : GLYPH_INPUTS).map(
			({ id }) => {
				const buffer = byId.get(id);
				if (buffer === undefined)
					throw new Error("Draw refers to a buffer that was never uploaded");
				return buffer;
			},
		);
	}
}

function createPipeline(
	device: GPUDevice,
	label: string,
	code: string,
	inputs: VertexInputs,
	format: GPUTextureFormat,
	bindGroupLayouts: GPUBindGroupLayout[],
): GPURenderPipeline {
	const module = device.createShaderModule({ label, code });
	const over: GPUBlendComponent = {
		srcFactor: "one",
		dstFactor: "one-minus-src-alpha",
	};
	return device.createRenderPipeline({
		label,
		layout: device.createPipelineLayout({ bindGroupLayouts }),
		vertex: {
			module,
			buffers: inputs.map(({ format, stride }, shaderLocation) => ({
				arrayStride: stride,
				stepMode: "instance",
				attributes: [{ shaderLocation, offset: 0, format }],
			})),
		},
		fragment: {
			module,
			targets: [{ format, blend: { color: over, alpha: over } }],
		},
		primitive: { topology: "triangle-strip" },
	});
}

/** Fills one WGSL `Draw`. Offsets are in floats; vec3f fields start on multiples of four. */
function writeDraw(
	target: Float32Array,
	transform: DrawTransform,
	material: TextMaterial = {},
): void {
	const { wave, gradient } = material;
	target.set(
		[
			transform.x,
			transform.y,
			Math.cos(transform.rotation),
			Math.sin(transform.rotation),
		],
		0,
	);
	target.set(
		[
			wave?.amplitude ?? 0,
			wave?.wavelength ?? 1,
			wave?.speed ?? 0,
			transform.scale,
		],
		4,
	);
	target.set(
		[gradient ? 1 : 0, gradient?.period ?? 1, gradient?.speed ?? 0],
		8,
	);
	if (gradient !== undefined) {
		target.set(gradient.from, 12);
		target.set(gradient.to, 16);
	}
	target.set([transform.anchorX, transform.anchorY], 20);
}

type Children = Extract<
	CommandBufferView<Bindings>["displayList"],
	{ kind: "replace" }
>["value"]["children"];

function readSpans(children: Children): readonly Span[] {
	const spans: Span[] = [];
	for (const child of children) {
		if (child.kind !== "instance" || child.transform === undefined) {
			throw new Error(
				"The direct codec should emit one transformed instance per draw",
			);
		}
		const { input } = child.value;
		const span = input.instance.value.input;
		if (span.kind !== "glyph" && span.kind !== "decoration") {
			throw new Error(`This renderer does not draw "${span.kind}" spans`);
		}
		if (span.recordCount === 0) continue;
		spans.push({
			atlas: span.resource,
			buffers: Array.from(input.buffers),
			transform: child.transform,
			material: input.material,
			start: span.recordIndex,
			count: span.recordCount,
		});
	}
	return spans;
}

function markDirty(
	buffer: RetainedBuffer,
	offset: number,
	byteLength: number,
): void {
	buffer.dirtyStart = Math.min(buffer.dirtyStart, offset);
	buffer.dirtyEnd = Math.max(buffer.dirtyEnd, offset + byteLength);
}
