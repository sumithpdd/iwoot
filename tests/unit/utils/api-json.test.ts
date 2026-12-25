import { describe, expect, it } from "vitest"
import { parseApiJson } from "@/lib/api/http"

describe("parseApiJson", () => {
  it("parses JSON payloads", () => {
    expect(parseApiJson('[{"id":"p1"}]')).toEqual([{ id: "p1" }])
  })

  it("rejects HTML error pages instead of throwing a JSON token error", () => {
    expect(() => parseApiJson("<!DOCTYPE html><html></html>")).toThrow(
      /web page instead of JSON/
    )
  })
})
