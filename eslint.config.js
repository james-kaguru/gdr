// ESLint flat config: an array of config objects, applied in order. A later
// object overrides an earlier one for the files it matches.
import js from "@eslint/js";
import prettier from "eslint-config-prettier";
import reactHooks from "eslint-plugin-react-hooks";
import { defineConfig, globalIgnores } from "eslint/config";
import globals from "globals";
import tseslint from "typescript-eslint";

export default defineConfig([
	// Build output and generated files. Files in .gitignore are not skipped by
	// themselves, unlike Biome, so list them here.
	globalIgnores(["**/dist/", "**/.astro/", "**/node_modules/"]),

	// Rules that catch real JS mistakes (unused variables, unreachable code...).
	js.configs.recommended,

	// The same for TypeScript. This set only reads syntax, so it is fast. The
	// stricter "type-checked" sets would run the TypeScript compiler as well.
	tseslint.configs.recommended,

	{
		files: ["**/*.{ts,tsx}"],
		languageOptions: {
			// The engine and examples run in the browser.
			globals: globals.browser,
		},
		rules: {
			// Same as Biome's noExplicitAny: a warning, so `any` stays visible
			// without failing the check.
			"@typescript-eslint/no-explicit-any": "warn",
			// A warning, as in Biome: unused code is often half-written work.
			// A leading underscore marks a parameter as unused on purpose, e.g.
			// `(_delta, elapsed) => ...`.
			"@typescript-eslint/no-unused-vars": [
				"warn",
				{ argsIgnorePattern: "^_", varsIgnorePattern: "^_" },
			],
		},
	},

	// The rules of hooks: hooks only at the top level, and useEffect lists
	// every value it uses. Only the React examples need them.
	{
		files: ["apps/website/**/*.tsx"],
		extends: [reactHooks.configs.flat.recommended],
	},

	// Config files run in Node, not the browser.
	{
		files: ["*.js", "apps/website/*.{js,mjs,ts}"],
		languageOptions: { globals: globals.node },
	},

	// Last, so it wins: turns off every rule that is about formatting.
	// Prettier owns formatting, and the two would fight otherwise.
	prettier,
]);
