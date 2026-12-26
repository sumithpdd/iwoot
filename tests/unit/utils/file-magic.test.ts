import { describe, expect, it } from "vitest"
import { assertImageOrPdfMagic, detectFileKind } from "@/lib/utils/file-magic"

describe("file magic", () => {
  it("detects JPEG bytes even when the name is wrong", () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10])
    expect(detectFileKind(jpeg)).toBe("jpeg")
  })

  it("rejects a text file pretending to be a JPEG", () => {
    const fake = Buffer.from("not-an-image.jpg")
    expect(() => assertImageOrPdfMagic(fake, false)).toThrow(/not a recognised/)
  })

  it("detects HEIC ftyp brands", () => {
    const heic = Buffer.alloc(12)
    heic.write("xxxxftypheic", 0, "ascii")
    expect(detectFileKind(heic)).toBe("heic")
  })
})
