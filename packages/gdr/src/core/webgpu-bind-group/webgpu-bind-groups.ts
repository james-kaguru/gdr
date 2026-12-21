import type { WebGPUBindGroup } from "./webgpu-bind-group";

export class WebGPUBindGroups {
	// The position in the array is the @group number in the shader.
	readonly bindGroups: WebGPUBindGroup[];

	constructor(bindGroups: WebGPUBindGroup[]) {
		this.bindGroups = bindGroups;
	}

	// For creating the pipeline layout, in the same order as `bindTo`.
	get layouts(): GPUBindGroupLayout[] {
		return this.bindGroups.map(({ layout }) => layout);
	}

	update() {
		for (const bindGroup of this.bindGroups) bindGroup.update();
	}

	// Works for both render and compute passes.
	bindTo(pass: GPUBindingCommandsMixin) {
		for (const [group, { gpuBindGroup }] of this.bindGroups.entries())
			pass.setBindGroup(group, gpuBindGroup);
	}
}
