export function resizeCanvas(canvas: HTMLCanvasElement) {
	const dpr = Math.min(window.devicePixelRatio || 1, 2);

	const w = Math.max(1, Math.floor(canvas.clientWidth * dpr));
	const h = Math.max(1, Math.floor(canvas.clientHeight * dpr));
	if (canvas.width !== w || canvas.height !== h) {
		canvas.width = w;
		canvas.height = h;
		return true; // caller should recreate attachments
	}
	return false;
}
