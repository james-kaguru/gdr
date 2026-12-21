import type gdr from "gdr";
import type { Camera } from "gdr";
import { DotPlane } from "./resources/dot-plane";
import { FrameResources } from "./resources/frame-resources";

export default class Renderer {
	device: gdr.WebGPUDevice;
	frameResources: FrameResources;
	dotPlane: DotPlane;

	constructor({ device }: { device: gdr.WebGPUDevice }) {
		this.device = device;

		this.frameResources = new FrameResources(device);

		this.dotPlane = new DotPlane(device, {
			frameBindGroup: this.frameResources.bindGroup,
			color: [0.02, 0.12, 0.45],
			width: 40,
			dotSize: 0.04,
		});
	}

	render(camera: Camera, elapsed: number) {
		this.frameResources.update(camera);
		this.dotPlane.update(elapsed);

		const encoder = this.device.createCommandEncoder();

		encoder.computePass({ label: "dot plane wave" }, (pass) => {
			this.dotPlane.runComputePass(pass);
		});

		encoder.renderPass({ label: "main" }, (pass) => {
			this.dotPlane.runPass(pass);
		});

		this.device.submit([encoder]);
	}
}
