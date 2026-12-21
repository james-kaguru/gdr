import { defineCollection } from "astro:content";
import { docsLoader } from "@astrojs/starlight/loaders";
import { docsSchema } from "@astrojs/starlight/schema";

// Starlight serves pages from the site root. The ids get a `docs/` prefix so
// src/content/docs/gdr/samples/dot-plane.mdx is at /docs/gdr/samples/dot-plane.
function generateId({ entry }: { entry: string }) {
	const path = entry.replace(/\.mdx?$/, "").replace(/(^|\/)index$/, "");
	return `docs/${path}`;
}

export const collections = {
	docs: defineCollection({
		loader: docsLoader({ generateId }),
		schema: docsSchema(),
	}),
};
