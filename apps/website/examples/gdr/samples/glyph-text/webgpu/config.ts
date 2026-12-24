/** Ties the pieces together into the config object that `glyph.handle()` accepts. */
import { msdf, type GlyphSchema } from '@pmndrs/glyph'
import { defineGlyphConfig, defineGlyphSchema, resourceLease } from '@pmndrs/glyph/core'
import { createAtlas, createAtlasLayout } from './atlas.ts'
import type { Bindings } from './bindings.ts'
import { codecDescriptor } from './codec.ts'
import { WebGPUTextRenderer, type DrawOptions } from './renderer.ts'
import { Text, type TextOptions } from './text.ts'

/** Each root (the handle itself, or a named `handle('hud')`) gets its own renderer. */
interface Boundary {
  readonly renderer: WebGPUTextRenderer
}

const schema: GlyphSchema<Bindings, Boundary> = defineGlyphSchema({
  program: (_: Boundary, program) => ({ program }),
  buffer: (_, input) => ({ input }),
  material: (_, material) => material,
  transform: (_, transform) => transform,
  batch: (_, input) => ({ input }),
  instance: (_, input) => ({ input }),
  instanceSpan: (_, input) => ({ input }),
})

export interface WebGPUConfigOptions {
  readonly device: GPUDevice
  /** Color format of the render passes text is drawn into. */
  readonly format: GPUTextureFormat
}

export function defineWebGPUConfig({ device, format: targetFormat }: WebGPUConfigOptions) {
  const atlasLayout = createAtlasLayout(device)
  return defineGlyphConfig({
    schema,
    fonts: { default: 'msdf', formats: { msdf } },
    encode: ({ ids }) => ({ descriptor: codecDescriptor(ids) }),
    // Called once per font resource; glyph disposes the lease when no text uses it any more.
    resolve: ({ format, payload }) => {
      if (format !== msdf.id) throw new TypeError(`This renderer draws MSDF fonts, not "${format}"`)
      const atlas = createAtlas(device, atlasLayout, payload)
      return resourceLease(atlas, () => atlas.dispose())
    },
    renderer: ({ boundary }) => boundary.renderer,
    root: {
      create: (context) => {
        const { fonts, services } = context
        if (fonts === undefined) throw new TypeError('The config must declare its font formats')
        const renderer = new WebGPUTextRenderer(device, targetFormat, atlasLayout)
        return context.create(
          {
            createText: (options: TextOptions) => new Text(fonts, services, options),
            draw: (pass: GPURenderPassEncoder, options: DrawOptions) => renderer.draw(pass, options),
            stats: () => renderer.stats,
          },
          { boundary: { renderer } },
        )
      },
    },
  })
}
