// Ported from https://webgpu.github.io/webgpu-samples/?sample=textRenderingMsdf

// The kerning map stores a spare map of character ID pairs with an associated
// X offset that should be applied to the character spacing when the second
// character ID is rendered after the first.
type KerningMap = Map<number, Map<number, number>>;

export interface MsdfChar {
	id: number;
	index: number;
	char: string;
	width: number;
	height: number;
	xoffset: number;
	yoffset: number;
	xadvance: number;
	chnl: number;
	x: number;
	y: number;
	page: number;
	charIndex: number;
}

// The parts of the .json file that are used here.
interface MsdfFontJson {
	pages: string[];
	chars: MsdfChar[];
	common: { lineHeight: number; scaleW: number; scaleH: number };
	kernings?: { first: number; second: number; amount: number }[];
}

export class MsdfFont {
	charCount: number;
	defaultChar: MsdfChar;
	constructor(
		public pipeline: GPURenderPipeline,
		public bindGroup: GPUBindGroup,
		public lineHeight: number,
		public chars: { [x: number]: MsdfChar },
		public kernings: KerningMap,
	) {
		const charArray = Object.values(chars);
		this.charCount = charArray.length;
		this.defaultChar = charArray[0];
	}

	getChar(charCode: number): MsdfChar {
		let char = this.chars[charCode];
		if (!char) {
			char = this.defaultChar;
		}
		return char;
	}

	// Gets the distance in pixels a line should advance for a given character code. If the upcoming
	// character code is given any kerning between the two characters will be taken into account.
	getXAdvance(charCode: number, nextCharCode = -1): number {
		const char = this.getChar(charCode);
		if (nextCharCode >= 0) {
			const kerning = this.kernings.get(charCode);
			if (kerning) {
				return char.xadvance + (kerning.get(nextCharCode) ?? 0);
			}
		}
		return char.xadvance;
	}
}

// What the text renderer shares with every font it makes.
export interface MsdfFontResources {
	bindGroupLayout: GPUBindGroupLayout;
	sampler: GPUSampler;
	pipeline: Promise<GPURenderPipeline>;
}

async function loadTexture(gpuDevice: GPUDevice, url: string) {
	const response = await fetch(url);
	if (!response.ok) throw new Error(`got ${response.status} loading ${url}`);

	const imageBitmap = await createImageBitmap(await response.blob());

	const texture = gpuDevice.createTexture({
		label: `MSDF font texture ${url}`,
		size: [imageBitmap.width, imageBitmap.height, 1],
		format: "rgba8unorm",
		usage:
			GPUTextureUsage.TEXTURE_BINDING |
			GPUTextureUsage.COPY_DST |
			GPUTextureUsage.RENDER_ATTACHMENT,
	});
	gpuDevice.queue.copyExternalImageToTexture(
		{ source: imageBitmap },
		{ texture },
		[imageBitmap.width, imageBitmap.height],
	);
	imageBitmap.close();

	return texture;
}

export async function createMsdfFont(
	gpuDevice: GPUDevice,
	fontJsonUrl: string,
	{ bindGroupLayout, sampler, pipeline }: MsdfFontResources,
): Promise<MsdfFont> {
	const response = await fetch(fontJsonUrl);
	if (!response.ok)
		throw new Error(`got ${response.status} loading ${fontJsonUrl}`);

	const json: MsdfFontJson = await response.json();

	const i = fontJsonUrl.lastIndexOf("/");
	const baseUrl = fontJsonUrl.substring(0, i + 1);

	const pagePromises = [];
	for (const pageUrl of json.pages) {
		pagePromises.push(loadTexture(gpuDevice, baseUrl + pageUrl));
	}

	const charCount = json.chars.length;
	const charsBuffer = gpuDevice.createBuffer({
		label: "MSDF character layout buffer",
		size: charCount * Float32Array.BYTES_PER_ELEMENT * 8,
		usage: GPUBufferUsage.STORAGE,
		mappedAtCreation: true,
	});

	const charsArray = new Float32Array(charsBuffer.getMappedRange());

	const u = 1 / json.common.scaleW;
	const v = 1 / json.common.scaleH;

	const chars: { [x: number]: MsdfChar } = {};

	let offset = 0;
	for (const [i, char] of json.chars.entries()) {
		chars[char.id] = char;
		chars[char.id].charIndex = i;
		charsArray[offset] = char.x * u; // texOffset.x
		charsArray[offset + 1] = char.y * v; // texOffset.y
		charsArray[offset + 2] = char.width * u; // texExtent.x
		charsArray[offset + 3] = char.height * v; // texExtent.y
		charsArray[offset + 4] = char.width; // size.x
		charsArray[offset + 5] = char.height; // size.y
		charsArray[offset + 6] = char.xoffset; // offset.x
		charsArray[offset + 7] = -char.yoffset; // offset.y
		offset += 8;
	}

	charsBuffer.unmap();

	const pageTextures = await Promise.all(pagePromises);

	const bindGroup = gpuDevice.createBindGroup({
		label: "msdf font bind group",
		layout: bindGroupLayout,
		entries: [
			{
				binding: 0,
				// TODO: Allow multi-page fonts
				resource: pageTextures[0].createView(),
			},
			{
				binding: 1,
				resource: sampler,
			},
			{
				binding: 2,
				resource: { buffer: charsBuffer },
			},
		],
	});

	const kernings: KerningMap = new Map();

	if (json.kernings) {
		for (const kearning of json.kernings) {
			let charKerning = kernings.get(kearning.first);
			if (!charKerning) {
				charKerning = new Map<number, number>();
				kernings.set(kearning.first, charKerning);
			}
			charKerning.set(kearning.second, kearning.amount);
		}
	}

	return new MsdfFont(
		await pipeline,
		bindGroup,
		json.common.lineHeight,
		chars,
		kernings,
	);
}
