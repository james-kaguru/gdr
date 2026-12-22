import { resizeCanvas } from "@site/src/utils/dom/resize-canvas";
import { mat4 } from "wgpu-matrix";
import {
	cubePositionOffset,
	cubeUVOffset,
	cubeVertexArray,
	cubeVertexCount,
	cubeVertexSize,
} from "./cube";
import cubeCode from "./cube.wesl?static";
import { type MsdfText, MsdfTextRenderer } from "./msdf-text";

const DEPTH_FORMAT = "depth24plus";

const LARGE_TEXT = `
WebGPU exposes an API for performing operations, such as rendering
and computation, on a Graphics Processing Unit.

Graphics Processing Units, or GPUs for short, have been essential
in enabling rich rendering and computational applications in personal
computing. WebGPU is an API that exposes the capabilities of GPU
hardware for the Web. The API is designed from the ground up to
efficiently map to (post-2014) native GPU APIs. WebGPU is not related
to WebGL and does not explicitly target OpenGL ES.

WebGPU sees physical GPU hardware as GPUAdapters. It provides a
connection to an adapter via GPUDevice, which manages resources, and
the device’s GPUQueues, which execute commands. GPUDevice may have
its own memory with high-speed access to the processing units.
GPUBuffer and GPUTexture are the physical resources backed by GPU
memory. GPUCommandBuffer and GPURenderBundle are containers for
user-recorded commands. GPUShaderModule contains shader code. The
other resources, such as GPUSampler or GPUBindGroup, configure the
way physical resources are used by the GPU.

GPUs execute commands encoded in GPUCommandBuffers by feeding data
through a pipeline, which is a mix of fixed-function and programmable
stages. Programmable stages execute shaders, which are special
programs designed to run on GPU hardware. Most of the state of a
pipeline is defined by a GPURenderPipeline or a GPUComputePipeline
object. The state not included in these pipeline objects is set
during encoding with commands, such as beginRenderPass() or
setBlendConstant().`;

type Vec3 = [number, number, number];
type Color = [number, number, number, number];

// One label per face of the cube, just outside of it.
const FACES: { text: string; color: Color; position: Vec3; rotation: Vec3 }[] =
	[
		{
			text: "Front",
			color: [1, 0, 0, 1],
			position: [0, 0, 1.1],
			rotation: [0, 0, 0],
		},
		{
			text: "Back",
			color: [0, 1, 1, 1],
			position: [0, 0, -1.1],
			rotation: [0, Math.PI, 0],
		},
		{
			text: "Right",
			color: [0, 1, 0, 1],
			position: [1.1, 0, 0],
			rotation: [0, Math.PI / 2, 0],
		},
		{
			text: "Left",
			color: [1, 0, 1, 1],
			position: [-1.1, 0, 0],
			rotation: [0, -Math.PI / 2, 0],
		},
		{
			text: "Top",
			color: [0, 0, 1, 1],
			position: [0, 1.1, 0],
			rotation: [-Math.PI / 2, 0, 0],
		},
		{
			text: "Bottom",
			color: [1, 1, 0, 1],
			position: [0, -1.1, 0],
			rotation: [Math.PI / 2, 0, 0],
		},
	];

function getFaceTransform(position: Vec3, rotation: Vec3) {
	const transform = mat4.translation(position);
	mat4.rotateX(transform, rotation[0], transform);
	mat4.rotateY(transform, rotation[1], transform);

	return transform;
}

// Plain WebGPU, ported from
// https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf
export default class App {
	private gpuDevice: GPUDevice | null = null;
	private frameId = 0;
	private destroyed = false;

	async init(canvas: HTMLCanvasElement) {
		resizeCanvas(canvas);

		const adapter = await navigator.gpu?.requestAdapter();
		if (!adapter) throw new Error("WebGPU is not available");

		const gpuDevice = await adapter.requestDevice();
		this.gpuDevice = gpuDevice;
		if (this.destroyed) return this.destroy();

		gpuDevice.addEventListener("uncapturederror", (event) => {
			console.error(event.error.message);
		});

		const context = canvas.getContext("webgpu");
		if (!context) throw new Error("webgpu context not found");

		const format = navigator.gpu.getPreferredCanvasFormat();
		context.configure({ device: gpuDevice, format });

		const textRenderer = new MsdfTextRenderer(gpuDevice, format, DEPTH_FORMAT);
		const font = await textRenderer.createFont("/fonts/ya-hei-ascii-msdf.json");
		// Destroyed while the font was loading.
		if (this.destroyed) return;

		const faces = FACES.map(({ text, color, position, rotation }) => ({
			text: textRenderer.formatText(font, text, {
				centered: true,
				pixelScale: 1 / 128,
				color,
			}),
			transform: getFaceTransform(position, rotation),
		}));
		const titleText = textRenderer.formatText(font, "WebGPU", {
			centered: true,
			pixelScale: 1 / 128,
		});
		const largeText = textRenderer.formatText(font, LARGE_TEXT, {
			pixelScale: 1 / 256,
		});
		const texts: MsdfText[] = [
			...faces.map(({ text }) => text),
			titleText,
			largeText,
		];

		const cube = this.createCube(gpuDevice, format);

		const depthView = gpuDevice
			.createTexture({
				label: "depth texture",
				size: [canvas.width, canvas.height],
				format: DEPTH_FORMAT,
				usage: GPUTextureUsage.RENDER_ATTACHMENT,
			})
			.createView();

		const projectionMatrix = mat4.perspective(
			(2 * Math.PI) / 5,
			canvas.width / canvas.height,
			1,
			100,
		);
		const viewMatrix = mat4.translation([0, 0, -5]);
		const viewProjectionMatrix = mat4.multiply(projectionMatrix, viewMatrix);

		textRenderer.updateCamera(projectionMatrix, viewMatrix);

		const start = Date.now();

		const update = () => {
			const now = Date.now() / 5000;

			const modelMatrix = mat4.translation([0, 2, -3]);
			mat4.rotate(
				modelMatrix,
				[Math.sin(now), Math.cos(now), 0],
				1,
				modelMatrix,
			);

			const cubeMatrix = mat4.multiply(viewProjectionMatrix, modelMatrix);
			gpuDevice.queue.writeBuffer(cube.uniformBuffer, 0, cubeMatrix);

			for (const { text, transform } of faces)
				text.setTransform(mat4.multiply(modelMatrix, transform));

			// The title and the long text scroll up, tilted away, and start over.
			const crawl = ((Date.now() - start) / 2500) % 14;
			const textMatrix = mat4.rotationX(-Math.PI / 8);
			mat4.translate(textMatrix, [0, crawl - 3, 0], textMatrix);
			titleText.setTransform(textMatrix);
			mat4.translate(textMatrix, [-3, -0.1, 0], textMatrix);
			largeText.setTransform(textMatrix);
		};

		const frame = () => {
			update();

			const encoder = gpuDevice.createCommandEncoder();
			const pass = encoder.beginRenderPass({
				label: "main",
				colorAttachments: [
					{
						view: context.getCurrentTexture().createView(),
						clearValue: [0, 0, 0, 1],
						loadOp: "clear",
						storeOp: "store",
					},
				],
				depthStencilAttachment: {
					view: depthView,
					depthClearValue: 1,
					depthLoadOp: "clear",
					depthStoreOp: "store",
				},
			});

			pass.setPipeline(cube.pipeline);
			pass.setBindGroup(0, cube.bindGroup);
			pass.setVertexBuffer(0, cube.vertexBuffer);
			pass.draw(cubeVertexCount);

			// After the cube: the text is blended over what is already there.
			textRenderer.render(pass, ...texts);

			pass.end();
			gpuDevice.queue.submit([encoder.finish()]);

			this.frameId = requestAnimationFrame(frame);
		};

		this.frameId = requestAnimationFrame(frame);
	}

	private createCube(gpuDevice: GPUDevice, format: GPUTextureFormat) {
		const vertexBuffer = gpuDevice.createBuffer({
			label: "cube vertices",
			size: cubeVertexArray.byteLength,
			usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
		});
		gpuDevice.queue.writeBuffer(vertexBuffer, 0, cubeVertexArray);

		const uniformBuffer = gpuDevice.createBuffer({
			label: "cube matrix",
			size: 4 * 16,
			usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
		});

		const module = gpuDevice.createShaderModule({
			label: "cube shader",
			code: cubeCode,
		});

		const pipeline = gpuDevice.createRenderPipeline({
			label: "cube pipeline",
			layout: "auto",
			vertex: {
				module,
				entryPoint: "vertexMain",
				buffers: [
					{
						arrayStride: cubeVertexSize,
						attributes: [
							{
								shaderLocation: 0,
								offset: cubePositionOffset,
								format: "float32x4",
							},
							{ shaderLocation: 1, offset: cubeUVOffset, format: "float32x2" },
						],
					},
				],
			},
			fragment: { module, entryPoint: "fragmentMain", targets: [{ format }] },
			primitive: { cullMode: "back" },
			depthStencil: {
				format: DEPTH_FORMAT,
				depthWriteEnabled: true,
				depthCompare: "less",
			},
		});

		const bindGroup = gpuDevice.createBindGroup({
			label: "cube bind group",
			layout: pipeline.getBindGroupLayout(0),
			entries: [{ binding: 0, resource: { buffer: uniformBuffer } }],
		});

		return { vertexBuffer, uniformBuffer, pipeline, bindGroup };
	}

	destroy() {
		this.destroyed = true;
		cancelAnimationFrame(this.frameId);

		// Frees every buffer and texture made from this device.
		this.gpuDevice?.destroy();
		this.gpuDevice = null;
	}
}
