import { useEffect, useRef } from "react";
import App from "./app";

export default function Shapes() {
	const ref = useRef<HTMLCanvasElement | null>(null);

	useEffect(() => {
		if (!ref.current) return;

		const canvas = ref.current;
		const app = new App();

		let cancelled = false;

		async function init() {
			await app.init(canvas);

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
		<canvas
			ref={ref}
			style={{
				display: "block",
				width: 500,
				height: 500,
			}}
		></canvas>
	);
}
