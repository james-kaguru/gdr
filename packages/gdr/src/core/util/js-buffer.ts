export interface CopyBufferOpts {
	srcByteOffset?: number;
	dstByteOffset?: number;
	byteLength?: number;
}

export type TypedArrays =
	| Int8Array
	| Uint8Array
	| Uint8ClampedArray
	| Int16Array
	| Uint16Array
	| Int32Array
	| Uint32Array
	| Float32Array
	| Float64Array;

type CopyArrayBuffer = ArrayBufferLike | TypedArrays;

export class JsBuffer {
	static copy(
		src: CopyArrayBuffer,
		dst: CopyArrayBuffer,
		opts: CopyBufferOpts = {
			srcByteOffset: 0,
			dstByteOffset: 0,
			byteLength: undefined,
		},
	) {
		//todo byte range check
		// TODO: offset semantics
		// - opts.srcByteOffset/dstByteOffset on a view are treated as absolute into
		//   .buffer and clamped to view.byteOffset (offset 4 on a view at 8 is ignored).
		//   Make them relative to the view: view.byteOffset + (opts.offset ?? 0).
		//   Check callers first (webgpu-struct-buffer, webgpu-array, primitives).
		// - default byteLength should be src.byteLength - (opts.srcByteOffset ?? 0),
		//   not the full src.byteLength, otherwise reading from an offset overruns.
		// - `opts.byteLength &&` treats 0 as unset; use `!== undefined`.
		/**
		  gdr.JsBuffer.copy(srcArrayView, dstArrayView, {
				dstOffset: 4,
				srcOffset: 12,
				byteLength: 24,
			});

			somehow doesnt cause an error
		 */

		let byteLength = src.byteLength;

		if (opts.byteLength && opts.byteLength <= src.byteLength) {
			byteLength = opts.byteLength;
		}

		//TODO: when src byte length is greater than dst remaining i.e 8 bytes to end an uploading 16 byte
		// TODO: simplify the if checks to be one cohseeive one
		let dstByteOffset = opts.dstByteOffset ? opts.dstByteOffset : 0;

		if (ArrayBuffer.isView(dst)) {
			if (dstByteOffset < dst.byteOffset) dstByteOffset = dst.byteOffset;
			if (!opts.dstByteOffset) dstByteOffset = dst.byteOffset;
		}

		const dstUint8View = ArrayBuffer.isView(dst)
			? new Uint8Array(dst.buffer, dstByteOffset, byteLength)
			: new Uint8Array(dst, dstByteOffset, byteLength);

		let srcByteOffset = opts.srcByteOffset ? opts.srcByteOffset : 0;

		if (ArrayBuffer.isView(src)) {
			if (srcByteOffset < src.byteOffset) srcByteOffset = src.byteOffset;
			if (!opts.srcByteOffset) srcByteOffset = src.byteOffset;
		}

		const srcUint8View = ArrayBuffer.isView(src)
			? new Uint8Array(src.buffer, srcByteOffset, byteLength)
			: new Uint8Array(src, srcByteOffset, byteLength);

		dstUint8View.set(srcUint8View);
	}
}
