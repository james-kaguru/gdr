import type { WebGPUDevice } from "../webgpu-device";

export type RenderPassOptions = Omit<
	GPURenderPassDescriptor,
	"label" | "colorAttachments" | "depthStencilAttachment"
> & {
	label: string;
	colorAttachments?: Partial<GPURenderPassColorAttachment>[];
	depthStencilAttachment?: Partial<GPURenderPassDepthStencilAttachment>;
};

export type ComputePassOptions = GPUComputePassDescriptor & { label: string };

const DEFAULT_COLOR_ATTACHMENT = {
	clearValue: { r: 0.9, g: 0.9, b: 0.9, a: 1 },
	loadOp: "clear",
	storeOp: "store",
} as const;

const DEFAULT_DEPTH_ATTACHMENT = {
	// The far end, so anything drawn first is nearer.
	depthClearValue: 1,
	depthLoadOp: "clear",
	depthStoreOp: "store",
} as const;

export class WebGPUCommandEncoder {
	readonly device: WebGPUDevice;
	readonly gpuEncoder: GPUCommandEncoder;

	constructor(device: WebGPUDevice) {
		this.device = device;
		this.gpuEncoder = device.gpuDevice.createCommandEncoder();
	}

	renderPass(
		{
			colorAttachments = [{}],
			depthStencilAttachment,
			...options
		}: RenderPassOptions,
		record: (pass: GPURenderPassEncoder) => void,
	) {
		const pass = this.gpuEncoder.beginRenderPass({
			...options,
			colorAttachments: colorAttachments.map((attachment) => ({
				...DEFAULT_COLOR_ATTACHMENT,
				...attachment,
				view: attachment.view ?? this.device.multisampledView,
				// Someone's own view may have nothing to resolve to.
				resolveTarget:
					attachment.resolveTarget ??
					(attachment.view ? undefined : this.device.canvasView),
			})),
			depthStencilAttachment: {
				...DEFAULT_DEPTH_ATTACHMENT,
				...depthStencilAttachment,
				view: depthStencilAttachment?.view ?? this.device.depthView,
			},
		});

		record(pass);
		pass.end();
	}

	computePass(
		options: ComputePassOptions,
		record: (pass: GPUComputePassEncoder) => void,
	) {
		const pass = this.gpuEncoder.beginComputePass(options);

		record(pass);
		pass.end();
	}
}
