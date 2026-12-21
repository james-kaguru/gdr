import { _linkSync, type LinkParams } from "wesl/core";
import type { WebGPUDevice } from "../webgpu-device";

// `.wgsl` and `.wesl?static` imports are strings that are ready to use,
// `.wesl?link` imports are LinkParams that still have to be linked.
export type ShaderSource = string | LinkParams;

// Only for `?link` sources, the others can't change anymore.
export interface ShaderLinkOptions {
	// Turns the parts of the shader marked with @if on or off.
	conditions?: LinkParams["conditions"];
	// The shader imports these with `import constants::NAME;`.
	constants?: LinkParams["constants"];
}

export interface WebGPUShaderModuleProps {
	label: string;
	source: ShaderSource;
	linkOptions?: ShaderLinkOptions;
	// Lets the browser compile early, before the pipeline is created.
	compilationHints?: GPUShaderModuleCompilationHint[];
}

export class WebGPUShaderModule {
	readonly label: string;
	// The final WGSL. Line numbers in shader errors refer to this.
	readonly code: string;
	readonly gpuShaderModule: GPUShaderModule;

	constructor(device: WebGPUDevice, props: WebGPUShaderModuleProps) {
		this.label = props.label;
		this.code = this.getCode(props);

		this.gpuShaderModule = device.gpuDevice.createShaderModule({
			label: `${props.label} shader`,
			code: this.code,
			compilationHints: props.compilationHints,
		});
	}

	private getCode({ label, source, linkOptions }: WebGPUShaderModuleProps) {
		if (typeof source !== "string") {
			// wesl's public link() is async, but only wraps this sync function.
			return _linkSync({ ...source, ...linkOptions }).dest.text;
		}

		if (linkOptions)
			throw new Error(
				`"${label}" shader: linkOptions only work with a "?link" import`,
			);

		return source;
	}
}
