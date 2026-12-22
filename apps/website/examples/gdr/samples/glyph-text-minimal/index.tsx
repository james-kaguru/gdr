import { useEffect, useRef } from "react";
import App from "./app";
import "./style.css";

const BODY_TEXT =
	"Edit this paragraph below. Glyph handles kerning, line breaking and justification, then sends only the changed " +
	"instance data. The renderer patches its buffers and draws each text with one instanced call.";

export default function GlyphTextMinimal() {
	const canvasRef = useRef<HTMLCanvasElement | null>(null);
	const controlsRef = useRef<HTMLFormElement | null>(null);
	const statsRef = useRef<HTMLOutputElement | null>(null);

	useEffect(() => {
		const canvas = canvasRef.current;
		const controls = controlsRef.current;
		const stats = statsRef.current;
		if (!canvas || !controls || !stats) return;

		const app = new App();

		app.init({ canvas, controls, stats }).catch((error) => {
			console.error(error);
			stats.value = "The example failed to start. See the console.";
			app.destroy();
		});

		return () => app.destroy();
	}, []);

	// `not-content` keeps Starlight's prose styles out.
	return (
		<div className="glyph-text-minimal not-content">
			<canvas
				ref={canvasRef}
				role="img"
				aria-label="Text drawn by a custom WebGPU renderer"
			></canvas>
			<form ref={controlsRef} onSubmit={(event) => event.preventDefault()}>
				<label>
					Text
					<textarea name="text" rows={4} defaultValue={BODY_TEXT} />
				</label>
				<label>
					Size
					<input name="size" type="range" min={10} max={48} defaultValue={20} />
				</label>
				<label>
					Align
					<select name="align" defaultValue="justify">
						<option>start</option>
						<option>center</option>
						<option>end</option>
						<option>justify</option>
					</select>
				</label>
				<output ref={statsRef}></output>
			</form>
		</div>
	);
}
