import { fileURLToPath } from "node:url";
import react from "@astrojs/react";
import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import viteWesl from "wesl-plugin/vite";

export default defineConfig({
	integrations: [
		starlight({
			title: "gdr",
			favicon: "/favicon.svg",
			customCss: ["./src/starlight.css"],
			// An empty directory means all of src/content/docs, so new folders
			// and pages show up in the sidebar without touching this file.
			sidebar: [{ autogenerate: { directory: "", collapsed: true } }],
		}),
		react(),
	],
	vite: {
		// viteWesl handles `import code from "./shader.wesl?static"`: it links the
		// file at build time and gives back a plain WGSL string (see wesl.toml).
		plugins: [viteWesl()],
		optimizeDeps: {
			// Pre-bundle what the examples import, so opening one for the first time
			// does not reload the page.
			entries: ["examples/**/*.tsx"],
		},
		resolve: {
			// `@site/...` is this folder (tsconfig.json has the same alias).
			alias: {
				"@site": fileURLToPath(new URL("./", import.meta.url)).slice(0, -1),
			},
		},
	},
});
