import { describe, expect, it, vi } from "vitest"
import sharp from "sharp"

vi.mock("server-only", () => ({}))

import { processImageForStorage } from "@/lib/server/image-process"

describe("processImageForStorage", () => {
  it("generates a JPEG thumbnail and keeps dimensions for a photo", async () => {
    const jpeg = await sharp({
      create: {
        width: 900,
        height: 600,
        channels: 3,
        background: { r: 20, g: 80, b: 160 },
      },
    })
      .jpeg()
      .toBuffer()

    const processed = await processImageForStorage(jpeg)
    expect(processed.displayMime).toBe("image/jpeg")
    expect(processed.thumbnailMime).toBe("image/jpeg")
    expect(processed.thumbnailBuffer.length).toBeGreaterThan(20)
    expect(processed.width).toBe(900)
    expect(processed.height).toBe(600)
    expect(processed.convertedFromHeic).toBe(false)
    const thumbMeta = await sharp(processed.thumbnailBuffer).metadata()
    expect(Math.max(thumbMeta.width || 0, thumbMeta.height || 0)).toBeLessThanOrEqual(400)
  })

  it("rejects bytes that are not an image", async () => {
    await expect(processImageForStorage(Buffer.from("hello"))).rejects.toThrow(
      /not a recognised/
    )
  })
})
