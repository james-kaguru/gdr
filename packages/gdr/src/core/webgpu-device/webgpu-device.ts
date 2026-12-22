import type { BaseAlignedArray } from "../host-array/aligned-array/base-aligned-array";
import { WebGPUAttachmentTexture } from "../webgpu-attachment-texture";
import {
	WebGPUBindGroup,
	type WebGPUBindGroupProps,
} from "../webgpu-bind-group";
import {
	BindingBuffer,
	type BindingBufferProps,
	IndexBuffer,
	type IndexBufferProps,
	VertexBuffers,
	type VertexBuffersProps,
} from "../webgpu-buffer";
import { WebGPUCommandEncoder } from "../webgpu-command-encoder";
import {
	WebGPUComputePipeline,
	type WebGPUComputePipelineProps,
	WebGPUPipelineLayout,
	type WebGPUPipelineLayoutProps,
	WebGPURenderPipeline,
	type WebGPURenderPipelineProps,
} from "../webgpu-pipeline";
import { WebGPUSampler, type WebGPUSamplerProps } from "../webgpu-sampler";
import {
	WebGPUShaderModule,
	type WebGPUShaderModuleProps,
} from "../webgpu-shader-module";
import { WebGPUTexture, type WebGPUTextureProps } from "../webgpu-texture";

type WebGPUDeviceProps = {
	gpuDevice: GPUDevice;
	canvas: HTMLCanvasElement;
	ctx: GPUCanvasContext;
};

export class WebGPUDevice {
	gpuDevice: GPUDevice;
	canvas: HTMLCanvasElement;
	ctx: GPUCanvasContext;
	format: GPUTextureFormat;
	viewFormat: GPUTextureFormat;
	depthFormat: GPUTextureFormat = "depth24plus";
	// Every pipeline and attachment must use the same count. WebGPU only has 1 and 4.
	readonly sampleCount = 4;
	private depthTexture: WebGPUAttachmentTexture;
	private multisampledTexture: WebGPUAttachmentTexture;

	constructor(props: WebGPUDeviceProps) {
		this.gpuDevice = props.gpuDevice;
		this.canvas = props.canvas;
		this.ctx = props.ctx;
		this.format = navigator.gpu.getPreferredCanvasFormat();
		this.viewFormat = `${this.format}-srgb` as GPUTextureFormat;
		this.depthTexture = new WebGPUAttachmentTexture(this, {
			label: "depth texture",
			format: this.depthFormat,
		});
		this.multisampledTexture = new WebGPUAttachmentTexture(this, {
			label: "multisampled texture",
			format: this.viewFormat,
		});

		this.init();
	}

	private init() {
		this.ctx.configure({
			device: this.gpuDevice,
			format: this.format,
			viewFormats: [this.viewFormat],
			alphaMode: "opaque",
		});

		this.gpuDevice.addEventListener("uncapturederror", (event) => {
			console.error((event as GPUUncapturedErrorEvent).error.message);
		});
	}

	get canvasView() {
		return this.ctx.getCurrentTexture().createView({ format: this.viewFormat });
	}

	// Always the same size as the canvas.
	get depthView() {
		const { width, height } = this.ctx.getCurrentTexture();

		return this.depthTexture.getView(width, height);
	}

	// What passes draw into. The canvas can't have several samples per pixel, so
	// this is averaged into it when the pass ends.
	get multisampledView() {
		const { width, height } = this.ctx.getCurrentTexture();

		return this.multisampledTexture.getView(width, height);
	}

	createBindingBuffer<TData extends BaseAlignedArray<any>>(
		props: BindingBufferProps<TData>,
	) {
		return new BindingBuffer(this, props);
	}

	createIndexBuffer(props: IndexBufferProps) {
		return new IndexBuffer(this, props);
	}

	createVertexBuffers(props: VertexBuffersProps) {
		return new VertexBuffers(this, props);
	}

	createBindGroup(props: WebGPUBindGroupProps) {
		return new WebGPUBindGroup(this, props);
	}

	createPipelineLayout(props: WebGPUPipelineLayoutProps) {
		return new WebGPUPipelineLayout(this, props);
	}

	createShaderModule(props: WebGPUShaderModuleProps) {
		return new WebGPUShaderModule(this, props);
	}

	createRenderPipeline(props: WebGPURenderPipelineProps) {
		return new WebGPURenderPipeline(this, props);
	}

	createComputePipeline(props: WebGPUComputePipelineProps) {
		return new WebGPUComputePipeline(this, props);
	}

	createTexture(props: WebGPUTextureProps) {
		return new WebGPUTexture(this, props);
	}

	createSampler(props: WebGPUSamplerProps) {
		return new WebGPUSampler(this, props);
	}

	createCommandEncoder() {
		return new WebGPUCommandEncoder(this);
	}

	submit(encoders: WebGPUCommandEncoder[]) {
		this.gpuDevice.queue.submit(
			encoders.map(({ gpuEncoder }) => gpuEncoder.finish()),
		);
	}
}

export interface CreateWebGPUDeviceProps {
	canvas: HTMLCanvasElement;
}

export async function createWebGPUDevice(
	props: CreateWebGPUDeviceProps,
): Promise<WebGPUDevice> {
	if (!props.canvas) throw new Error(`Canvas was not found`);

	if (!navigator.gpu) throw new Error("WebGPU is not available");

	const adapter = await navigator.gpu.requestAdapter({
		powerPreference: "high-performance",
	});

	if (!adapter) throw new Error("No suitable GPUAdapter found");

	const ctx = props.canvas.getContext("webgpu");
	if (!ctx) throw new Error("Could not get a webgpu context from the canvas");

	const gpuDevice = await adapter.requestDevice();

	const device = new WebGPUDevice({
		gpuDevice,
		canvas: props.canvas,
		ctx,
	});

	return device;
}
