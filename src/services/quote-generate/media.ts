import { loadImage } from "canvas"
import sharp from "sharp"
import loadImageFromUrl from "../image-load-url.js"

async function downloadMediaImage(media: string, mediaSize: number, type: string, crop: boolean, telegram: any): Promise<any> {
  type = type || "id"
  crop = crop !== undefined ? crop : true
  try {
    let mediaUrl: string | undefined
    if (type === "id") {
      mediaUrl = await telegram.getFileLink(media).catch(() => undefined)
    } else {
      mediaUrl = media
    }
    if (!mediaUrl) return null
    let load = await loadImageFromUrl(mediaUrl).catch(() => null)
    if (!load) return null
    if (crop) {
      try {
        const meta = await sharp(load).metadata()
        if (meta && meta.width && meta.height) {
          const size = Math.min(meta.width, meta.height)
          const left = Math.round((meta.width - size) / 2)
          const top = Math.round((meta.height - size) / 2)
          const cropped = await sharp(load)
            .extract({ width: size, height: size, left, top })
            .png({ force: true })
            .toBuffer()
          return await loadImage(cropped)
        }
      } catch (e) {
        // fallback
      }
    }
    return await loadImage(load)
  } catch (error) {
    console.error("Error in downloadMediaImage:", (error as Error).message)
    return null
  }
}

export default downloadMediaImage
