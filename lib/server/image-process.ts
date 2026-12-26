import "server-only"
import { createHash } from "crypto"
import convert from "heic-convert"
import sharp from "sharp"
import { assertImageOrPdfMagic, detectFileKind } from "@/lib/utils/file-magic"

const DISPLAY_MAX = 1600
const THUMB_MAX = 400
const JPEG_QUALITY = 82
const SMALL_BYTES = 1.5 * 1024 * 1024

export interface ProcessedImage {
  displayBuffer: Buffer
  displayMime: string
  displayExt: string
  thumbnailBuffer: Buffer
  thumbnailMime: "image/jpeg"
  originalBuffer?: Buffer
  originalMime?: string
  convertedFromHeic: boolean
  width: number
  height: number
  checksum: string
  sizeBytes: number
}

function checksumOf(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex")
}

export async function processImageForStorage(buffer: Buffer): Promise<ProcessedImage> {
  const magic = assertImageOrPdfMagic(buffer, false)
  let working = buffer
  let convertedFromHeic = false
  let originalBuffer: Buffer | undefined
  let originalMime: string | undefined

  if (magic.kind === "heic") {
    originalBuffer = buffer
    originalMime = magic.mimeType
    try {
      const converted = await convert({
        buffer,
        format: "JPEG",
        quality: 0.9,
      })
      working = Buffer.from(converted)
      convertedFromHeic = true
    } catch (error) {
      const msg = error instanceof Error ? error.message : "HEIC conversion failed"
      throw new Error(`Could not convert HEIC image to a browser preview: ${msg}`)
    }
  }

  const rotated = sharp(working, { failOn: "none" }).rotate()
  const meta = await rotated.metadata()
  const width = meta.width || 0
  const height = meta.height || 0
  const longest = Math.max(width, height)

  let displayBuffer: Buffer
  let displayMime: string
  let displayExt: string

  if (magic.kind === "gif" && !convertedFromHeic) {
    displayBuffer = working
    displayMime = "image/gif"
    displayExt = "gif"
  } else {
    let pipeline = sharp(working, { failOn: "none" }).rotate()
    if (longest > DISPLAY_MAX) {
      pipeline = pipeline.resize({
        width: DISPLAY_MAX,
        height: DISPLAY_MAX,
        fit: "inside",
        withoutEnlargement: true,
      })
    }
    const keepPng =
      magic.kind === "png" &&
      Boolean(meta.hasAlpha) &&
      working.length <= SMALL_BYTES &&
      longest <= DISPLAY_MAX
    const keepWebp =
      magic.kind === "webp" && working.length <= SMALL_BYTES && longest <= DISPLAY_MAX

    if (keepPng) {
      displayBuffer = await pipeline.png({ compressionLevel: 9 }).toBuffer()
      displayMime = "image/png"
      displayExt = "png"
    } else if (keepWebp) {
      displayBuffer = await pipeline.webp({ quality: JPEG_QUALITY }).toBuffer()
      displayMime = "image/webp"
      displayExt = "webp"
    } else {
      displayBuffer = await pipeline.jpeg({ quality: JPEG_QUALITY, mozjpeg: true }).toBuffer()
      displayMime = "image/jpeg"
      displayExt = "jpg"
    }
  }

  const thumbnailBuffer = await sharp(displayBuffer, { failOn: "none" })
    .rotate()
    .resize({
      width: THUMB_MAX,
      height: THUMB_MAX,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 75 })
    .toBuffer()

  const displayMeta = await sharp(displayBuffer, { failOn: "none" }).metadata()

  return {
    displayBuffer,
    displayMime,
    displayExt,
    thumbnailBuffer,
    thumbnailMime: "image/jpeg",
    originalBuffer,
    originalMime,
    convertedFromHeic,
    width: displayMeta.width || width,
    height: displayMeta.height || height,
    checksum: checksumOf(buffer),
    sizeBytes: buffer.length,
  }
}

/** Gemini and browsers need JPEG/PNG/WebP; convert HEIC previews without discarding the original. */
export async function previewBytesForModel(
  buffer: Buffer,
  mimeType: string
): Promise<{ buffer: Buffer; mimeType: string }> {
  if (detectFileKind(buffer) === "heic") {
    const processed = await processImageForStorage(buffer)
    return { buffer: processed.displayBuffer, mimeType: processed.displayMime }
  }
  return { buffer, mimeType: mimeType.startsWith("image/") ? mimeType : "image/jpeg" }
}
