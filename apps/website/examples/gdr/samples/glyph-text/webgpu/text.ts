import type {
  Constraints,
  Font,
  FontFaceRasterOf,
  FontFaceSelection,
  GlyphFormattedText,
  GlyphHandleFonts,
  GlyphRootServices,
  GlyphTextController,
  ParagraphLayout,
  ParagraphLayoutSummary,
  RasterFormatRequest,
  TextStyle,
} from '@pmndrs/glyph'
import { msdf } from '@pmndrs/glyph'
import type { Bindings, DrawTransform, TextMaterial, TextTransform } from './bindings.ts'

export type FontInput = FontFaceSelection<typeof msdf | RasterFormatRequest<typeof msdf> | undefined>
type Raster = FontFaceRasterOf<FontInput>

export interface TextOptions {
  readonly font: FontInput
  /** Plain text, or text with styled spans. */
  readonly text: string | GlyphFormattedText<Raster, TextMaterial>
  readonly style?: TextStyle
  readonly layout?: ParagraphLayout
  readonly constraints?: Constraints
  /** Compared by identity: keep one object and mutate it to animate. */
  readonly material?: TextMaterial
}

/** A retained text. Changes show up after the next `glyph.shape()`; `transform` changes need no shaping. */
export class Text {
  readonly #transform: DrawTransform = { x: 0, y: 0, scale: 1, rotation: 0, anchorX: 0, anchorY: 0 }
  readonly #fonts: GlyphHandleFonts

  /**
   * Where the text is drawn. `x` and `y` place its anchor (`constraints.anchor`, top left by default), and `scale`
   * and `rotation` pivot around it. Mutate the fields; the renderer reads them on every draw.
   */
  get transform(): TextTransform {
    return this.#transform
  }

  readonly #controller: GlyphTextController<Raster, TextMaterial, DrawTransform>
  #font: Font<Raster>
  #options: TextOptions

  constructor(fonts: GlyphHandleFonts, services: Pick<GlyphRootServices<Bindings, void>, 'createText'>, options: TextOptions) {
    this.#fonts = fonts
    this.#options = options
    this.#font = fonts.acquire(options.font)
    try {
      this.#controller = services.createText(this.#state(options, this.#font))
    } catch (error) {
      this.#font.dispose()
      throw error
    }
    this.#syncAnchor()
  }

  update(changes: Partial<TextOptions>): void {
    const next = { ...this.#options, ...changes }
    const font = next.font === this.#options.font ? this.#font : this.#fonts.acquire(next.font)
    try {
      this.#controller.update(this.#state(next, font))
    } catch (error) {
      if (font !== this.#font) font.dispose()
      throw error
    }
    if (font !== this.#font) this.#font.dispose()
    this.#font = font
    this.#options = next
    this.#syncAnchor()
  }

  /** Layout metrics for the current options. Works before the first draw. */
  measure(): ParagraphLayoutSummary {
    return this.#controller.measure()
  }

  dispose(): void {
    if (this.#controller.disposed) return
    this.#controller.dispose()
    this.#font.dispose()
  }

  #state({ font: _, ...options }: TextOptions, font: Font<Raster>) {
    return { ...options, font, transform: this.#transform }
  }

  /**
   * Glyph lays text out from the top left of its box and reports the anchor as a translation; applying it is the
   * host's job. The offset depends on the layout, so it is refreshed after every change. Unanchored texts skip the
   * measurement.
   */
  #syncAnchor(): void {
    const { anchorOffset } =
      this.#options.constraints?.anchor === undefined ? { anchorOffset: { x: 0, y: 0 } } : this.#controller.measure()
    this.#transform.anchorX = anchorOffset.x
    this.#transform.anchorY = anchorOffset.y
  }
}
