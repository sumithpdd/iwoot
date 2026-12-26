import { describe, expect, it } from "vitest"
import {
  coerceProductImagesForPersist,
  normalizeProductImages,
  sanitizeImageEntriesForSave,
} from "@/lib/utils/product-images"

describe("normalizeProductImages", () => {
  it("keeps legacy string URLs", () => {
    expect(normalizeProductImages(["https://example.com/a.jpg"])).toEqual([
      { url: "https://example.com/a.jpg", tags: [] },
    ])
  })

  it("preserves media metadata fields", () => {
    const out = normalizeProductImages([
      {
        url: "https://example.com/p.jpg",
        tags: ["box"],
        id: "media_abc",
        mediaCategory: "packaging",
        visibility: "private",
        checksum: "deadbeef",
        isPrimary: true,
        thumbnailUrl: "https://example.com/p.thumb.jpg",
        originalUrl: "https://example.com/p.heic",
        sizeBytes: 1200,
        mimeType: "image/jpeg",
        description: "Outer box",
        source: "mcp",
        uploadedAt: "2026-12-10T00:00:00.000Z",
        originalName: "box.jpg",
      },
    ])
    expect(out[0]).toMatchObject({
      url: "https://example.com/p.jpg",
      tags: ["box"],
      id: "media_abc",
      mediaCategory: "packaging",
      visibility: "private",
      checksum: "deadbeef",
      isPrimary: true,
      thumbnailUrl: "https://example.com/p.thumb.jpg",
      originalUrl: "https://example.com/p.heic",
      sizeBytes: 1200,
      mimeType: "image/jpeg",
      description: "Outer box",
      source: "mcp",
    })
  })

  it("drops invalid mediaCategory", () => {
    const out = normalizeProductImages([
      {
        url: "https://example.com/p.jpg",
        mediaCategory: "not_a_real_category",
      },
    ])
    expect(out[0].mediaCategory).toBeUndefined()
  })
})

describe("sanitizeImageEntriesForSave", () => {
  it("does not strip metadata when saving from UI", () => {
    const saved = sanitizeImageEntriesForSave([
      {
        url: " https://example.com/x.png ",
        tags: [" front "],
        id: "media_1",
        mediaCategory: "product_photo",
        visibility: "private",
        checksum: "abc",
      },
    ])
    expect(saved?.[0]).toMatchObject({
      url: "https://example.com/x.png",
      tags: ["front"],
      id: "media_1",
      mediaCategory: "product_photo",
      visibility: "private",
      checksum: "abc",
    })
  })
})

describe("coerceProductImagesForPersist", () => {
  it("round-trips metadata", () => {
    const coerced = coerceProductImagesForPersist([
      {
        url: "https://example.com/r.pdf",
        mediaCategory: "invoice",
        visibility: "private",
        id: "media_doc",
      },
    ])
    expect(coerced?.[0]).toMatchObject({
      url: "https://example.com/r.pdf",
      id: "media_doc",
      mediaCategory: "invoice",
      visibility: "private",
    })
  })
})
