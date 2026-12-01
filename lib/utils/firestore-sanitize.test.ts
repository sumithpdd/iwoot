import { describe, expect, it } from "vitest"
import {
  hasUndefinedOwnKeys,
  pickDefined,
  stripUndefinedDeep,
} from "@/lib/utils/firestore-sanitize"

describe("stripUndefinedDeep", () => {
  it("removes undefined own keys", () => {
    const input = {
      name: "Sonos Move",
      targetPrice: undefined,
      description: undefined,
      brand: "Sonos",
      nested: { a: 1, b: undefined },
      list: [1, undefined, 2],
    }
    expect(stripUndefinedDeep(input)).toEqual({
      name: "Sonos Move",
      brand: "Sonos",
      nested: { a: 1 },
      list: [1, 2],
    })
  })

  it("preserves null (explicit clear)", () => {
    expect(stripUndefinedDeep({ targetPrice: null, notes: null })).toEqual({
      targetPrice: null,
      notes: null,
    })
  })

  it("leaves FieldValue-like non-plain objects alone", () => {
    class FakeDelete {
      kind = "delete"
    }
    const del = new FakeDelete()
    const out = stripUndefinedDeep({ x: del, y: undefined })
    expect(out).toEqual({ x: del })
  })
})

describe("pickDefined", () => {
  it("builds partial updates without inventing defaults", () => {
    const patch = pickDefined({
      name: "Arc",
      description: undefined,
      targetPrice: undefined,
      model: "S12",
      wantBasketId: null,
    })
    expect(patch).toEqual({ name: "Arc", model: "S12", wantBasketId: null })
    expect(hasUndefinedOwnKeys(patch as Record<string, unknown>)).toBe(false)
  })

  it("supports omitted optional product create payloads", () => {
    const createPayload = pickDefined({
      type: "want" as const,
      name: "MacBook",
      brand: "Apple",
      website: "https://www.apple.com/uk/",
      originalPrice: 5249,
      date: "2026-11-10",
      userId: "uid",
      targetPrice: undefined,
      description: undefined,
      currentPrice: undefined,
      model: undefined,
      buyingStage: "researching",
      researchVisits: [],
    })
    expect(createPayload).toEqual({
      type: "want",
      name: "MacBook",
      brand: "Apple",
      website: "https://www.apple.com/uk/",
      originalPrice: 5249,
      date: "2026-11-10",
      userId: "uid",
      buyingStage: "researching",
      researchVisits: [],
    })
    expect("targetPrice" in createPayload).toBe(false)
    expect("description" in createPayload).toBe(false)
  })
})
