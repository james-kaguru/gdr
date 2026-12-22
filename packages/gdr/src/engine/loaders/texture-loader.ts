import type { WebGPUDevice } from "../../core/webgpu-device";
import type {
	BindingTexture,
	BindingTextureProps,
} from "../../core/webgpu-texture";

export interface TextureLoaderProps {
	decode?: ImageBitmapOptions;
}

export interface LoadTextureProps extends Omit<
	BindingTextureProps,
	"data" | "width" | "height"
> {
	url: string;
}

export class TextureLoader {
	readonly device: WebGPUDevice;
	private readonly decode: ImageBitmapOptions;

	constructor(device: WebGPUDevice, { decode = {} }: TextureLoaderProps = {}) {
		this.device = device;
		this.decode = decode;
	}

	async load({ url, ...props }: LoadTextureProps): Promise<BindingTexture> {
		const res = await fetch(url);

		if (!res.ok)
			throw new Error(`"${props.label}": got ${res.status} loading ${url}`);

		const bitmap = await createImageBitmap(await res.blob(), this.decode);

		try {
			return this.device.createBindingTexture({ ...props, data: bitmap });
		} finally {
			bitmap.close();
		}
	}
}
