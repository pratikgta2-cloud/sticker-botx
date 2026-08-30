import { createCanvas } from 'canvas'
import { prepareText } from './text-prepare.js'
import { shrinkWrap, getLineDirection } from './text-layout.js'
import { renderText } from './text-render.js'

export { getLineDirection }

interface TextEntity {
  type: string
  offset: number
  length: number
  custom_emoji_id?: string
}

export async function drawMultilineText(
  text: string,
  entities: string | TextEntity[] | null | undefined,
  fontSize: number,
  fontColor: string,
  textX: number,
  textY: number,
  maxWidth: number,
  maxHeight: number,
  emojiBrand?: string,
  telegram?: any
): Promise<any> {
  const prepared = await prepareText(text, entities, fontSize, emojiBrand, telegram)
  if (prepared.segments.length === 0) {
    return createCanvas(1, 1)
  }
  const layout = shrinkWrap(prepared, maxWidth, maxHeight)
  return renderText(layout, prepared, fontColor)
}
