// Prettier formats; ESLint only finds mistakes. These options keep the style
// Biome used, so switching changes as few lines as possible.
/** @type {import("prettier").Config} */
export default {
	useTabs: true,
	// Double quotes are already Prettier's default, said here so it is clear.
	singleQuote: false,
	plugins: ["prettier-plugin-astro"],
};
