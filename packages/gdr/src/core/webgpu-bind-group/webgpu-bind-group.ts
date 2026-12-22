import type { BindingBuffer } from "../webgpu-buffer/binding-buffer";
import type { WebGPUDevice } from "../webgpu-device";
import type { WebGPUSampler } from "../webgpu-sampler";
import type { BindingTexture, TextureBindingOptions } from "../webgpu-texture";

interface BindGroupEntryBase {
	label: string;
	visibility: GPUShaderStageFlags;
}

export interface BufferBindGroupEntry extends BindGroupEntryBase {
	buffer: BindingBuffer<any>;
	// Storage buffers default to "read-only-storage".
	type?: GPUBufferBindingType;
	texture?: never;
	sampler?: never;
}

export interface TextureBindGroupEntry
	extends BindGroupEntryBase, TextureBindingOptions {
	texture: BindingTexture;
	buffer?: never;
	sampler?: never;
}

export interface SamplerBindGroupEntry extends BindGroupEntryBase {
	sampler: WebGPUSampler;
	// Defaults to what the sampler's own settings need.
	type?: GPUSamplerBindingType;
	buffer?: never;
	texture?: never;
}

export type WebGPUBindGroupEntry =
	BufferBindGroupEntry | TextureBindGroupEntry | SamplerBindGroupEntry;

export interface WebGPUBindGroupProps {
	label: string;
	// The position in the array is the @binding number in the shader.
	entries: WebGPUBindGroupEntry[];
}

export class WebGPUBindGroup {
	readonly label: string;
	readonly entries: WebGPUBindGroupEntry[];

	readonly layout: GPUBindGroupLayout;
	readonly gpuBindGroup: GPUBindGroup;

	constructor(device: WebGPUDevice, { label, entries }: WebGPUBindGroupProps) {
		this.label = label;
		this.entries = entries;

		this.layout = device.gpuDevice.createBindGroupLayout({
			label: `${label} layout`,
			entries: entries.map((entry, binding) =>
				this.layoutEntry(entry, binding),
			),
		});

		this.gpuBindGroup = device.gpuDevice.createBindGroup({
			label,
			layout: this.layout,
			entries: entries.map((entry, binding) =>
				this.bindGroupEntry(entry, binding),
			),
		});
	}

	update() {
		for (const { buffer } of this.entries) buffer?.update();
	}

	private layoutEntry(
		entry: WebGPUBindGroupEntry,
		binding: number,
	): GPUBindGroupLayoutEntry {
		const { visibility } = entry;

		if (entry.texture)
			return entry.texture.layoutEntry(binding, visibility, {
				sampleType: entry.sampleType,
				viewDimension: entry.viewDimension,
			});

		if (entry.sampler)
			return entry.sampler.layoutEntry(binding, visibility, entry.type);

		this.checkType(entry, binding);

		return entry.buffer.layoutEntry(binding, visibility, entry.type);
	}

	private bindGroupEntry(
		entry: WebGPUBindGroupEntry,
		binding: number,
	): GPUBindGroupEntry {
		if (entry.texture)
			return entry.texture.bindGroupEntry(binding, entry.viewDimension);

		if (entry.sampler) return entry.sampler.bindGroupEntry(binding);

		return entry.buffer.bindGroupEntry(binding);
	}

	private checkType(
		{ label, buffer, type }: BufferBindGroupEntry,
		binding: number,
	) {
		if (!type) return;

		if ((type === "uniform") !== (buffer.usage === "uniform"))
			throw new Error(
				`"${this.label}" entry "${label}" (binding ${binding}): a ${buffer.usage} buffer can't be bound as ${type}`,
			);
	}
}
