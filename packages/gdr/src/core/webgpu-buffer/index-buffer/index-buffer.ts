import type { IndexArray } from "../../host-array/index-array";
import type { WebGPUDevice } from "../../webgpu-device";
import { WebGPUBuffer } from "../webgpu-buffer";

export interface IndexBufferProps {
	label: string;
	data: IndexArray;
}

export class IndexBuffer extends WebGPUBuffer<IndexArray> {
	readonly format: GPUIndexFormat;
	readonly indexCount: number;

	constructor(device: WebGPUDevice, props: IndexBufferProps) {
		super(device, {
			label: props.label,
			data: props.data,
			usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST,
		});

		this.format = props.data.format;
		this.indexCount = props.data.indexCount;
	}

	bindTo(pass: GPURenderCommandsMixin) {
		pass.setIndexBuffer(this.gpuBuffer, this.format);
	}
}
