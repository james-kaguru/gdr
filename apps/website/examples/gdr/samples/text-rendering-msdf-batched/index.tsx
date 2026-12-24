import { useEffect, useRef } from "react";
import App from "./app";

export default function TextRenderingMsdfBatched() {
	const ref = useRef<HTMLCanvasElement | null>(null);

	useEffect(() => {
		if (!ref.current) return;

		const app = new App();

		app.init(ref.current).catch((error) => {
			console.error(error);
			app.destroy();
		});

		return () => app.destroy();
	}, []);

	return <canvas ref={ref} style={{ width: 500, height: 500 }}></canvas>;
}
