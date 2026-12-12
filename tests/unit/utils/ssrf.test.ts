import { describe, expect, it } from "vitest"
import { assertSafeRemoteUrl } from "@/lib/utils/ssrf"

describe("assertSafeRemoteUrl", () => {
  it("allows https public hosts", () => {
    const url = assertSafeRemoteUrl("https://cdn.example.com/photo.jpg")
    expect(url.hostname).toBe("cdn.example.com")
  })

  it("blocks localhost and private IPs", () => {
    expect(() => assertSafeRemoteUrl("http://localhost/x")).toThrow()
    expect(() => assertSafeRemoteUrl("http://127.0.0.1/x")).toThrow()
    expect(() => assertSafeRemoteUrl("http://192.168.1.1/x")).toThrow()
    expect(() => assertSafeRemoteUrl("http://10.0.0.5/x")).toThrow()
    expect(() =>
      assertSafeRemoteUrl("http://metadata.google.internal/")
    ).toThrow()
  })

  it("rejects non-http schemes", () => {
    expect(() => assertSafeRemoteUrl("file:///etc/passwd")).toThrow()
    expect(() => assertSafeRemoteUrl("ftp://example.com/a")).toThrow()
  })
})
