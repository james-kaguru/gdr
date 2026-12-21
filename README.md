# gdr

A small WebGPU engine, and a website with an example of how to use it.

- `packages/gdr`: the engine
- `apps/website`: the site, built with [Astro](https://astro.build/) and its
  [Starlight](https://starlight.astro.build/) docs theme

Run these from this folder:

```bash
pnpm install
pnpm dev        # dev server
pnpm build      # static site in apps/website/dist/
pnpm serve      # serve the built site
pnpm typecheck
```

The website uses gdr's TypeScript files directly (`import { ... } from "gdr"`), so
gdr has no build step and changes to it show up in `pnpm dev` right away.

## Adding a page

Pages live in `apps/website/src/content/docs/`. A file at `gdr/samples/dot-plane.mdx` is served at
`/docs/gdr/samples/dot-plane/` and appears in the sidebar by itself. Every page needs
a `title`:

```mdx
---
title: dot-plane
---

import Example from "@site/examples/gdr/samples/dot-plane";

<Example client:only="react" />
```

`client:only="react"` makes the example run only in the browser. Without it,
Astro also runs the component at build time, where there is no `window` or
`navigator.gpu`.

- `@site/` is `apps/website`.
- Files in `apps/website/public/` are served from `/`.
- Shaders are [WESL](https://wesl-lang.dev/) files. `import code from
  "./shader.wesl?static"` gives a plain WGSL string.

## License

[MIT](LICENSE)
