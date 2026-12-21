/**
 *
 *
 **/

import type { HostArray, HostArrayValue } from "../host-array/host-array";
import { RawArray } from "../host-array/raw-array";
import { JsBuffer } from "../util";
import type { WebGPUDevice } from "../webgpu-device";

type WebGPUBufferProps<TData extends HostArray<any>> = {
	label: string;
	// TODO: make usage typesage
	usage: GPUBufferUsageFlags;
	data: TData;
};

export class WebGPUBuffer<TData extends HostArray<any> = HostArray<any>> {
	readonly gpuBuffer: GPUBuffer;
	readonly label: string;
	readonly data: TData;

	readonly byteLength: number = 0;
	private unpaddedByteLength: number = 0;
	private device: WebGPUDevice;

	// True when `data` has changes the GPU has not seen yet. Starts false because
	// the constructor already uploads the initial data.
	protected dirty = false;

	constructor(device: WebGPUDevice, props: WebGPUBufferProps<TData>) {
		this.device = device;
		// TODO : descriptive labeling with usage
		this.label = props.label;
		this.data = props.data;

		this.unpaddedByteLength = props.data.arrayBuffer.byteLength;

		this.byteLength = Math.ceil(this.unpaddedByteLength / 4) * 4;

		this.gpuBuffer = this.device.gpuDevice.createBuffer({
			size: this.byteLength,
			usage: props.usage,
			label: props.label,
			mappedAtCreation: true,
		});

		try {
			JsBuffer.copy(props.data.arrayBuffer, this.gpuBuffer.getMappedRange());
		} finally {
			this.gpuBuffer.unmap();
		}
	}

	// Changes the CPU data only, call `update` to upload it.
	// Calling `data.set` directly skips the dirty flag, so `update` misses it.
	set(value: HostArrayValue<TData>) {
		this.data.set(value);
		this.dirty = true;
	}

	// Uploads the data to the GPU, only if it changed since the last upload.
	// TODO: upload only the changed bytes instead of the whole buffer. `set` could
	// track the lowest and highest byte touched. Only worth it for big arrays.
	// TODO: a compute shader can write to a storage buffer, which leaves the CPU data
	// out of date, and the next upload would overwrite the results. When that is
	// needed, copy the results back first: data.set(await buffer.read(...)), which
	// works as is for RawArray but needs a raw byte copy for aligned arrays.
	update() {
		if (!this.dirty) return;

		this.device.gpuDevice.queue.writeBuffer(
			this.gpuBuffer,
			0,
			this.getPaddedData(),
		);
		this.dirty = false;
	}

	// writeBuffer only accepts multiples of 4 bytes, e.g. 3 uint16 indices are 6
	// bytes and have to be sent as 8.
	private getPaddedData(): ArrayBufferLike {
		if (this.unpaddedByteLength === this.byteLength)
			return this.data.arrayBuffer;

		const padded = new ArrayBuffer(this.byteLength);
		JsBuffer.copy(this.data.arrayBuffer, padded);

		return padded;
	}

	async read(byteOffset: number, byteLength: number): Promise<ArrayBuffer> {
		// TODO: check if current buffer is mappable so that we can use it instead.
		// TODO: use byteOffset and lenght

		const dstBuffer = new WebGPUBuffer(this.device, {
			label: `${this.label} Mapped Readable Buffer`,
			usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
			data: new RawArray({ arr: new ArrayBuffer(this.gpuBuffer.size) }),
		});

		const encoder = this.device.gpuDevice.createCommandEncoder();

		encoder.copyBufferToBuffer(
			this.gpuBuffer,
			0,
			dstBuffer.gpuBuffer,
			0,
			dstBuffer.gpuBuffer.size,
		);

		this.device.gpuDevice.queue.submit([encoder.finish()]);

		await dstBuffer.gpuBuffer.mapAsync(
			GPUMapMode.READ,
			0,
			dstBuffer.gpuBuffer.size,
		);

		const cpuDstBuffer = dstBuffer.gpuBuffer.getMappedRange();
		const cpuBuffer = cpuDstBuffer.slice(0);

		dstBuffer.gpuBuffer.unmap();
		dstBuffer.gpuBuffer.destroy();

		return cpuBuffer;
	}
}
