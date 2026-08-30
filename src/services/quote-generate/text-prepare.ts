import { createCanvas, loadImage } from 'canvas'
import sharp from 'sharp'
import loadImageFromUrl from '../image-load-url.js'
import EmojiDb from 'emoji-db'
const emojiDb = new EmojiDb()
import { loadBrand } from '../emoji-image.js'
import {
  BREAK_REGEX, SPACE_REGEX, CJK_REGEX,
  ENTITY_TYPES_MONOSPACE, ENTITY_TYPES_MENTION,
  EMOJI_SCALE, LEFT_STICKY_PUNCTUATION, KINSOKU_START, KINSOKU_END
} from './constants.js'

interface StyledChar {
  char: string
  styles: string[]
  emoji?: { index: number; code: string }
  customEmojiId?: string
}

interface EmojiResult {
  offset: number
  length: number
  found: string
}

export interface TextEntity {
  type: string
  offset: number
  length: number
  custom_emoji_id?: string
}

export interface Segment {
  text: string
  kind: string
  styles: string[]
  font: string
  emojiImage: any
  emojiCode: string | null
  customEmojiId: string | null
  width: number
  _graphemeWidths?: { widths: number[]; texts: string[] } | null
}

interface FontMetricsResult {
  ascent: number
  descent: number
}

export interface PreparedText {
  segments: Segment[]
  fontSize: number
  lineHeight: number
  emojiSize: number
  ascent: number
  descent: number
  computeGraphemeWidths: (segment: Segment) => { widths: number[]; texts: string[] } | null
}

export const wordSegmenter = new Intl.Segmenter('en', { granularity: 'word' })
export const graphemeSegmenter = new Intl.Segmenter('en', { granularity: 'grapheme' })

let measureCanvas: any = null
let measureCtx: any = null

export function getMeasureCtx(): any {
  if (!measureCtx) {
    measureCanvas = createCanvas(1, 1)
    measureCtx = measureCanvas.getContext('2d')
  }
  return measureCtx
}

const emojiImageCache = new Map<string, any>()

const PROBE_TALL = 'ẤÅЇĎ'
const PROBE_DEEP = 'jqyḑộ'
const fontMetricsCache = new Map<number, FontMetricsResult>()

export function fontMetrics(fontSize: number): FontMetricsResult {
  let m = fontMetricsCache.get(fontSize)
  if (m) return m
  const ctx = getMeasureCtx()
  ctx.font = `${fontSize}px NotoSans`
  const em = ctx.measureText('Mg')
  const tall = ctx.measureText(PROBE_TALL)
  const deep = ctx.measureText(PROBE_DEEP)
  const emAscent = Number.isFinite(em.emHeightAscent) ? em.emHeightAscent : fontSize * 1.05
  const emDescent = Number.isFinite(em.emHeightDescent) ? em.emHeightDescent : fontSize * 0.3
  m = {
    ascent: Math.ceil(Math.max(emAscent, tall.actualBoundingBoxAscent || 0, fontSize * 0.85)),
    descent: Math.ceil(Math.max(emDescent, deep.actualBoundingBoxDescent || 0, fontSize * 0.3))
  }
  fontMetricsCache.set(fontSize, m)
  return m
}

export function resolveFont(styles: string[], fontSize: number): string {
  let fontType = ''
  let fontName = 'NotoSans'
  if (styles.includes('bold')) fontType += 'bold '
  if (styles.includes('italic')) fontType += 'italic '
  if (styles.includes('monospace')) fontName = 'NotoSansMono'
  return `${fontType}${fontSize}px ${fontName}`
}

function buildStyledChars(text: string, entities: string | TextEntity[]): StyledChar[] {
  const chars = text.split('')
  const styledChars: StyledChar[] = chars.map(char => ({ char, styles: [] as string[] }))
  if (entities && typeof entities === 'string') {
    for (const sc of styledChars) sc.styles.push(entities)
  }
  if (Array.isArray(entities)) {
    for (const entity of entities) {
      const style = ENTITY_TYPES_MONOSPACE.includes(entity.type)
        ? 'monospace'
        : ENTITY_TYPES_MENTION.includes(entity.type)
          ? 'mention'
          : entity.type
      if (entity.type === 'custom_emoji') {
        styledChars[entity.offset].customEmojiId = entity.custom_emoji_id
      }
      for (let i = entity.offset; i < entity.offset + entity.length; i++) {
        if (styledChars[i]) styledChars[i].styles.push(style)
      }
    }
  }
  return styledChars
}

function mapEmojis(text: string, styledChars: StyledChar[]): EmojiResult[] {
  const emojis = emojiDb.searchFromText({ input: text, fixCodePoints: true }) as EmojiResult[]
  for (let eIdx = 0; eIdx < emojis.length; eIdx++) {
    const emoji = emojis[eIdx]
    for (let i = emoji.offset; i < emoji.offset + emoji.length; i++) {
      if (styledChars[i]) {
        styledChars[i].emoji = { index: eIdx, code: emoji.found }
      }
    }
  }
  return emojis
}

const emojiLoadingPromises = new Map<string, Promise<any>>()

async function loadEmojiImages(emojis: EmojiResult[], emojiBrand?: string): Promise<Map<string, any>> {
  const emojiImageJson = loadBrand(emojiBrand || 'apple') as Record<string, string>
  let fallbackBrand = 'apple'
  if (emojiBrand === 'blob') fallbackBrand = 'google'
  const fallbackJson = loadBrand(fallbackBrand) as Record<string, string>
  const localMap = new Map<string, any>()
  const promises: Promise<any>[] = []
  for (const emoji of emojis) {
    const cacheKey = `${emojiBrand}:${emoji.found}`
    if (emojiImageCache.has(cacheKey)) {
      localMap.set(emoji.found, emojiImageCache.get(cacheKey))
    } else if (emojiLoadingPromises.has(cacheKey)) {
      promises.push(emojiLoadingPromises.get(cacheKey)!.then(img => {
        if (img) localMap.set(emoji.found, img)
      }))
    } else if (!localMap.has(emoji.found)) {
      const p = (async () => {
        const base = emojiImageJson[emoji.found]
        let image = null
        if (base) {
          try {
            image = await loadImage(Buffer.from(base, 'base64'))
          } catch (e) {
            try { image = await loadImage(Buffer.from(fallbackJson[emoji.found], 'base64')) } catch (e2) { }
          }
        } else {
          try { image = await loadImage(Buffer.from(fallbackJson[emoji.found], 'base64')) } catch (e) { }
        }
        if (image) {
          emojiImageCache.set(cacheKey, image)
          localMap.set(emoji.found, image)
        }
        return image
      })()
      emojiLoadingPromises.set(cacheKey, p)
      promises.push(p.finally(() => emojiLoadingPromises.delete(cacheKey)))
    }
  }
  await Promise.all(promises)
  return localMap
}

async function loadCustomEmojis(customEmojiIds: string[], telegram: any): Promise<Record<string, any>> {
  const result: Record<string, any> = {}
  if (customEmojiIds.length === 0 || !telegram) return result
  const stickers = await telegram.callApi('getCustomEmojiStickers', {
    custom_emoji_ids: customEmojiIds
  }).catch(() => null)
  if (!stickers) return result
  const promises = stickers.map(async (sticker: any) => {
    if (!sticker.thumb || !sticker.thumb.file_id) return
    const fileLink = await telegram.getFileLink(sticker.thumb.file_id).catch(() => null)
    if (!fileLink) return
    const data = await loadImageFromUrl(fileLink).catch(() => null)
    if (!data) return
    const png = await sharp(data).png({ lossless: true, force: true } as any).toBuffer()
    result[sticker.custom_emoji_id] = await loadImage(png).catch(() => null)
  })
  await Promise.all(promises).catch(() => {})
  return result
}

function pushSegment(
  segments: Segment[],
  styledChars: StyledChar[],
  start: number,
  end: number,
  fontSize: number,
  emojiSize: number,
  emojiMap: Map<string, any>,
  customEmojiMap: Record<string, any>
): void {
  const first = styledChars[start]
  let text = ''
  for (let i = start; i < end; i++) text += styledChars[i].char
  let kind = 'text'
  if (text.match(BREAK_REGEX)) kind = 'break'
  else if (text.match(SPACE_REGEX) && !text.match(/\S/)) kind = 'space'
  else if (first.emoji) kind = 'emoji'
  let emojiImage: any = null
  const emojiCode = first.emoji ? first.emoji.code : null
  const customEmojiId = first.customEmojiId || null
  if (first.emoji) {
    if (customEmojiId && customEmojiMap[customEmojiId]) {
      emojiImage = customEmojiMap[customEmojiId]
    } else {
      emojiImage = emojiMap.get(first.emoji.code) || null
    }
    kind = 'emoji'
  }
  segments.push({
    text,
    kind,
    styles: [...first.styles],
    font: resolveFont(first.styles, fontSize),
    emojiImage,
    emojiCode,
    customEmojiId,
    width: 0
  })
}

function tokenize(
  text: string,
  styledChars: StyledChar[],
  fontSize: number,
  emojiMap: Map<string, any>,
  customEmojiMap: Record<string, any>
): Segment[] {
  const segments: Segment[] = []
  const emojiSize = fontSize * EMOJI_SCALE
  const wordSegs = [...wordSegmenter.segment(text)]
  for (const wordSeg of wordSegs) {
    const start = (wordSeg as any).index
    const end = start + (wordSeg as any).segment.length
    let subStart = start
    for (let i = start; i < end; i++) {
      const cur = styledChars[i]
      const prev = i > subStart ? styledChars[i - 1] : null
      const isBreak = !!(cur.char.match(BREAK_REGEX))
      const needsSplit = isBreak || (prev && (
        (cur.emoji && !prev.emoji) ||
        (!cur.emoji && prev.emoji) ||
        (cur.emoji && prev.emoji && cur.emoji.index !== prev.emoji.index) ||
        (cur.styles.toString() !== prev.styles.toString())
      ))
      if (needsSplit) {
        if (i > subStart) {
          pushSegment(segments, styledChars, subStart, i, fontSize, emojiSize, emojiMap, customEmojiMap)
        }
        subStart = i
      }
    }
    if (subStart < end) {
      pushSegment(segments, styledChars, subStart, end, fontSize, emojiSize, emojiMap, customEmojiMap)
    }
  }
  return segments
}

function splitCJKSegments(segments: Segment[], fontSize: number): Segment[] {
  const result: Segment[] = []
  for (const seg of segments) {
    if (seg.kind !== 'text' || !seg.text.match(CJK_REGEX)) {
      result.push(seg)
      continue
    }
    const graphemes = [...graphemeSegmenter.segment(seg.text)]
    if (graphemes.length <= 1) { result.push(seg); continue }
    let runStart = 0
    let runIsCJK = !!(graphemes[0].segment as string).match(CJK_REGEX)
    for (let g = 1; g <= graphemes.length; g++) {
      const curIsCJK = g < graphemes.length ? !!((graphemes[g] as any).segment as string).match(CJK_REGEX) : !runIsCJK
      if (curIsCJK !== runIsCJK || g === graphemes.length) {
        if (runIsCJK) {
          for (let j = runStart; j < g; j++) {
            result.push({
              text: (graphemes[j] as any).segment as string, kind: 'text', styles: [...seg.styles],
              font: seg.font, emojiImage: null, emojiCode: null, customEmojiId: null, width: 0
            })
          }
        } else {
          let runText = ''
          for (let j = runStart; j < g; j++) runText += (graphemes[j] as any).segment as string
          result.push({
            text: runText, kind: 'text', styles: [...seg.styles],
            font: seg.font, emojiImage: null, emojiCode: null, customEmojiId: null, width: 0
          })
        }
        runStart = g
        runIsCJK = curIsCJK
      }
    }
  }
  return result
}

function mergePunctuation(segments: Segment[]): Segment[] {
  const result: Segment[] = []
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]
    if (seg.kind === 'text' && seg.text.length === 1 && LEFT_STICKY_PUNCTUATION.has(seg.text) && result.length > 0) {
      const prev = result[result.length - 1]
      if (prev.kind === 'text' && prev.styles.toString() === seg.styles.toString()) {
        prev.text += seg.text; prev.width = 0; (prev as any)._graphemeWidths = null; continue
      }
    }
    result.push(seg)
  }
  return result
}

function applyKinsoku(segments: Segment[]): Segment[] {
  const result: Segment[] = []
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i]
    if (seg.kind === 'text' && seg.text.length === 1 && KINSOKU_START.has(seg.text) && result.length > 0) {
      const prev = result[result.length - 1]
      if (prev.kind === 'text' && prev.styles.toString() === seg.styles.toString()) {
        prev.text += seg.text; prev.width = 0; (prev as any)._graphemeWidths = null; continue
      }
    }
    if (seg.kind === 'text' && seg.text.length === 1 && KINSOKU_END.has(seg.text) && i + 1 < segments.length) {
      const next = segments[i + 1]
      if (next.kind === 'text' && seg.styles.toString() === next.styles.toString()) {
        segments[i + 1] = {
          text: seg.text + next.text, kind: next.kind, styles: [...next.styles],
          font: next.font, emojiImage: next.emojiImage, emojiCode: next.emojiCode,
          customEmojiId: next.customEmojiId, width: 0, _graphemeWidths: null
        }
        continue
      }
    }
    result.push(seg)
  }
  return result
}

function measureSegments(segments: Segment[], fontSize: number): void {
  const ctx = getMeasureCtx()
  const emojiSize = fontSize * EMOJI_SCALE
  let currentFont: string | null = null
  for (const seg of segments) {
    if (seg.kind === 'emoji') { seg.width = emojiSize; continue }
    if (seg.kind === 'break') { seg.width = 0; continue }
    if (currentFont !== seg.font) { ctx.font = seg.font; currentFont = seg.font }
    seg.width = ctx.measureText(seg.text).width
  }
}

export function computeGraphemeWidths(segment: Segment): { widths: number[]; texts: string[] } | null {
  if (segment._graphemeWidths) return segment._graphemeWidths
  const ctx = getMeasureCtx()
  ctx.font = segment.font
  const graphemes = [...graphemeSegmenter.segment(segment.text)]
  const widths = graphemes.map(g => ctx.measureText((g as any).segment as string).width)
  const texts = graphemes.map(g => (g as any).segment as string)
  segment._graphemeWidths = { widths, texts }
  return segment._graphemeWidths
}

export async function prepareText(
  text: string,
  entities: string | TextEntity[] | null | undefined,
  fontSize: number,
  emojiBrand?: string,
  telegram?: any
): Promise<PreparedText> {
  if (!text) {
    return {
      segments: [], fontSize, lineHeight: fontSize * 1.2,
      emojiSize: fontSize * EMOJI_SCALE,
      ...fontMetrics(fontSize),
      computeGraphemeWidths
    }
  }
  text = text.replace(/і/g, 'i')
  const styledChars = buildStyledChars(text, entities as any)
  const emojis = mapEmojis(text, styledChars)
  const emojiMap = await loadEmojiImages(emojis, emojiBrand)
  const customEmojiIds: string[] = []
  for (const sc of styledChars) { if (sc.customEmojiId) customEmojiIds.push(sc.customEmojiId) }
  const customEmojiMap = await loadCustomEmojis(customEmojiIds, telegram)
  let segments = tokenize(text, styledChars, fontSize, emojiMap, customEmojiMap)
  segments = splitCJKSegments(segments, fontSize)
  segments = mergePunctuation(segments)
  segments = applyKinsoku(segments)
  measureSegments(segments, fontSize)
  return {
    segments, fontSize, lineHeight: fontSize * 1.2,
    emojiSize: fontSize * EMOJI_SCALE,
    ...fontMetrics(fontSize),
    computeGraphemeWidths
  }
}
