export type DetectedFileKind =
  | "jpeg"
  | "png"
  | "webp"
  | "gif"
  | "heic"
  | "pdf"
  | "unknown"

export function detectFileKind(buffer: Buffer): DetectedFileKind {
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "jpeg"
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return "png"
  }
  if (
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP"
  ) {
    return "webp"
  }
  if (buffer.length >= 6 && buffer.toString("ascii", 0, 3) === "GIF") {
    return "gif"
  }
  if (buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp") {
    const brand = buffer.toString("ascii", 8, 12).toLowerCase()
    if (["heic", "heif", "mif1", "msf1", "heix"].includes(brand)) return "heic"
  }
  if (buffer.length >= 4 && buffer.toString("ascii", 0, 4) === "%PDF") {
    return "pdf"
  }
  return "unknown"
}

export function mimeFromFileKind(kind: DetectedFileKind): string | null {
  switch (kind) {
    case "jpeg":
      return "image/jpeg"
    case "png":
      return "image/png"
    case "webp":
      return "image/webp"
    case "gif":
      return "image/gif"
    case "heic":
      return "image/heic"
    case "pdf":
      return "application/pdf"
    default:
      return null
  }
}

export function assertImageOrPdfMagic(
  buffer: Buffer,
  allowPdf: boolean
): { kind: DetectedFileKind; mimeType: string } {
  const kind = detectFileKind(buffer)
  if (kind === "unknown") {
    throw new Error("File content is not a recognised image or PDF")
  }
  if (kind === "pdf" && !allowPdf) {
    throw new Error("PDF is not allowed for this upload")
  }
  const mimeType = mimeFromFileKind(kind)
  if (!mimeType) {
    throw new Error("Unsupported file type")
  }
  return { kind, mimeType }
}
