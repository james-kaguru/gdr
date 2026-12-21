import { useEffect, useRef } from "react";
import App from "./app";

export default function DotPlane() {
	const ref = useRef<HTMLCanvasElement | null>(null);
	const appRef = useRef<App | null>(null);

	useEffect(() => {
		if (!ref.current) return;

		const canvas = ref.current;

		const app = new App();
		appRef.current = app;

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
			appRef.current = null;
		};
	}, []);
	return (
		<div>
			<canvas
				ref={ref}
				style={{
					width: 500,
					height: 500,
				}}
			></canvas>
		</div>
	);
}
