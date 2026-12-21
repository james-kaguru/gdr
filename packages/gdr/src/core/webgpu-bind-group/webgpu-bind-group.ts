import type { BindingBuffer } from "../webgpu-buffer/binding-buffer";
import type { WebGPUDevice } from "../webgpu-device";

// TODO: support textures and samplers as other kinds of entries.
export interface WebGPUBindGroupEntry {
	label: string;
	buffer: BindingBuffer<any>;
	visibility: GPUShaderStageFlags;
	// Storage buffers default to "read-only-storage".
	type?: GPUBufferBindingType;
}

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
			entries: entries.map((entry, binding) => {
				this.checkType(entry, binding);

				return entry.buffer.layoutEntry(binding, entry.visibility, entry.type);
			}),
		});

		this.gpuBindGroup = device.gpuDevice.createBindGroup({
			label,
			layout: this.layout,
			entries: entries.map(({ buffer }, binding) =>
				buffer.bindGroupEntry(binding),
			),
		});
	}

	update() {
		for (const { buffer } of this.entries) buffer.update();
	}

	private checkType(
		{ label, buffer, type }: WebGPUBindGroupEntry,
		binding: number,
	) {
		if (!type) return;

		if ((type === "uniform") !== (buffer.usage === "uniform"))
			throw new Error(
				`"${this.label}" entry "${label}" (binding ${binding}): a ${buffer.usage} buffer can't be bound as ${type}`,
			);
	}
}
