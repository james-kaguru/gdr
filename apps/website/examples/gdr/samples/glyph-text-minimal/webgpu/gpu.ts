/** Creates a buffer holding `data`, which later `queue.writeBuffer` calls may update. */
export function createBufferWithData(
	device: GPUDevice,
	data: Uint8Array<ArrayBuffer> | Float32Array<ArrayBuffer>,
	usage: GPUBufferUsageFlags,
): GPUBuffer {
	const buffer = device.createBuffer({
		size: Math.max(16, data.byteLength),
		usage: usage | GPUBufferUsage.COPY_DST,
	});
	device.queue.writeBuffer(buffer, 0, data);
	return buffer;
}
