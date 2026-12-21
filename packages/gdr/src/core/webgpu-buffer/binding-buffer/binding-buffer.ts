import type { BaseAlignedArray } from "../../host-array/aligned-array/base-aligned-array";
import type { WebGPUDevice } from "../../webgpu-device";
import { WebGPUBuffer } from "../webgpu-buffer";

export type BindingBufferUsage = "uniform" | "storage";

export interface BindingBufferProps<TData extends BaseAlignedArray<any>> {
	label: string;
	usage: BindingBufferUsage;
	data: TData;
}

export class BindingBuffer<
	TData extends BaseAlignedArray<any>,
> extends WebGPUBuffer<TData> {
	readonly usage: BindingBufferUsage;

	constructor(device: WebGPUDevice, props: BindingBufferProps<TData>) {
		super(device, {
			label: props.label,
			data: props.data,
			usage: getUsageFlags(props.usage),
		});

		this.usage = props.usage;
	}

	// Vertex shaders can't use writable storage, so read only is the safe default.
	private get defaultType(): GPUBufferBindingType {
		return this.usage === "uniform" ? "uniform" : "read-only-storage";
	}

	layoutEntry(
		binding: number,
		visibility: GPUShaderStageFlags,
		type: GPUBufferBindingType = this.defaultType,
	): GPUBindGroupLayoutEntry {
		return {
			binding,
			visibility,
			buffer: { type, minBindingSize: this.byteLength },
		};
	}

	bindGroupEntry(binding: number): GPUBindGroupEntry {
		return { binding, resource: { buffer: this.gpuBuffer } };
	}
}

function getUsageFlags(usage: BindingBufferUsage): GPUBufferUsageFlags {
	if (usage === "uniform")
		return GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST;

	// COPY_SRC so storage results can be read back with `read()`.
	return (
		GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC
	);
}
