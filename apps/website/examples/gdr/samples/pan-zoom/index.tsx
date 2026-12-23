import { useEffect, useRef } from "react";
import App from "./app";

export default function PanZoom() {
	const ref = useRef<HTMLCanvasElement | null>(null);
	const guiRef = useRef<HTMLDivElement | null>(null);

	useEffect(() => {
		if (!ref.current || !guiRef.current) return;

		const canvas = ref.current;
		const guiContainer = guiRef.current;
		const app = new App();

		let cancelled = false;

		async function init() {
			await app.init(canvas, guiContainer);

			// Unmounted while init was still awaiting.
			if (cancelled) {
				app.destroy();
			}
		}

		init();

		return () => {
			cancelled = true;
			app.destroy();
		};
	}, []);

	return (
		// not-content keeps the text styles of the docs away from the gui.
		<div className="not-content" style={{ position: "relative", width: 500 }}>
			<canvas
				ref={ref}
				style={{
					display: "block",
					width: 500,
					height: 500,
				}}
			></canvas>
			<div ref={guiRef} style={{ position: "absolute", top: 8, right: 8 }} />
		</div>
	);
}
