import "server-only"
import {
  createTagDoc,
  deleteTagDoc,
  getTagById,
  listTagsByUser,
  updateTagDoc,
} from "@/lib/server/repositories/tags.repository"
import {
  getProductById,
  listProductsByUser,
  updateProductDoc,
} from "@/lib/server/repositories/products.repository"
import {
  getWantBasketById,
  listWantBasketsByUser,
  updateWantBasketDoc,
} from "@/lib/server/repositories/want-baskets.repository"
import {
  getReceiptById,
  listReceiptsByUser,
  updateReceiptDoc,
} from "@/lib/server/repositories/receipts.repository"
import { getNoteById, updateNoteDoc } from "@/lib/server/repositories/notes.repository"
import { TAG_SCHEMA_VERSION, type TagTargetType, type UserTag } from "@/lib/types/tag"
import { tagSlug } from "@/lib/utils/tag-slug"
import { validateTagInput } from "@/lib/validators/tag.validator"
import type { HaveProduct, Product } from "@/lib/types/product"

function uniqueIds(ids: string[] | undefined, tagId: string, remove = false): string[] {
  const set = new Set(ids || [])
  if (remove) set.delete(tagId)
  else set.add(tagId)
  return [...set]
}

async function ownedTag(uid: string, tagId: string): Promise<UserTag | null> {
  const tag = await getTagById(tagId)
  if (!tag || tag.ownerId !== uid) return null
  return tag
}

export async function createTag(
  uid: string,
  input: { displayName: string; colour?: string; description?: string }
) {
  const validation = validateTagInput(input)
  if (!validation.valid) return { ok: false as const, error: validation.errors.join(", ") }
  const slug = tagSlug(input.displayName)
  if (!slug) return { ok: false as const, error: "displayName must contain letters or numbers" }
  const existing = (await listTagsByUser(uid)).find((tag) => tag.slug === slug)
  if (existing) return { ok: true as const, tag: existing, existed: true }
  const id = await createTagDoc({
    ownerId: uid,
    schemaVersion: TAG_SCHEMA_VERSION,
    displayName: input.displayName.trim(),
    slug,
    colour: input.colour?.trim() || "#4f46e5",
    description: input.description?.trim(),
  })
  const tag = await getTagById(id)
  return { ok: true as const, tag: { ...tag, id }, existed: false }
}

export async function listTags(uid: string) {
  const tags = await listTagsByUser(uid)
  return { ok: true as const, count: tags.length, tags }
}

export async function renameTag(
  uid: string,
  input: { tagId: string; displayName?: string; colour?: string; description?: string }
) {
  const tag = await ownedTag(uid, input.tagId)
  if (!tag) return { ok: false as const, error: "Tag not found" }
  const updates: Record<string, unknown> = {}
  if (input.displayName !== undefined) {
    const slug = tagSlug(input.displayName)
    if (!slug) return { ok: false as const, error: "displayName must contain letters or numbers" }
    const clash = (await listTagsByUser(uid)).find(
      (row) => row.slug === slug && row.id !== tag.id
    )
    if (clash) return { ok: false as const, error: "A tag with that name already exists" }
    updates.displayName = input.displayName.trim()
    updates.slug = slug
  }
  if (input.colour !== undefined) updates.colour = input.colour
  if (input.description !== undefined) updates.description = input.description
  await updateTagDoc(tag.id!, updates)
  return { ok: true as const, tag: { ...tag, ...updates } }
}

async function applyTagToTarget(
  uid: string,
  tagId: string,
  targetType: TagTargetType,
  targetId: string,
  remove: boolean
) {
  if (targetType === "product") {
    const product = await getProductById(targetId)
    if (!product || product.userId !== uid) return { ok: false as const, error: "Product not found" }
    await updateProductDoc(targetId, { tagIds: uniqueIds(product.tagIds, tagId, remove) })
    return { ok: true as const }
  }
  if (targetType === "want_basket") {
    const basket = await getWantBasketById(targetId)
    if (!basket || basket.userId !== uid) return { ok: false as const, error: "Basket not found" }
    await updateWantBasketDoc(targetId, { tagIds: uniqueIds(basket.tagIds, tagId, remove) })
    return { ok: true as const }
  }
  if (targetType === "receipt") {
    const receipt = await getReceiptById(targetId)
    if (!receipt || receipt.userId !== uid) return { ok: false as const, error: "Receipt not found" }
    await updateReceiptDoc(targetId, { tagIds: uniqueIds(receipt.tagIds, tagId, remove) })
    return { ok: true as const }
  }
  if (targetType === "note") {
    const note = await getNoteById(targetId)
    if (!note || note.ownerId !== uid) return { ok: false as const, error: "Note not found" }
    await updateNoteDoc(targetId, { tagIds: uniqueIds(note.tagIds, tagId, remove) })
    return { ok: true as const }
  }
  if (targetType === "purchase_group") {
    const members = (await listProductsByUser(uid)).filter(
      (product) => product.type === "have" && (product as HaveProduct).purchaseGroupId === targetId
    )
    if (!members.length) return { ok: false as const, error: "Purchase group not found" }
    for (const product of members) {
      await updateProductDoc(product.id!, { tagIds: uniqueIds(product.tagIds, tagId, remove) })
    }
    return { ok: true as const }
  }
  if (targetType === "research") {
    const product = await getProductById(targetId)
    if (!product || product.userId !== uid) return { ok: false as const, error: "Product not found" }
    await updateProductDoc(targetId, { tagIds: uniqueIds(product.tagIds, tagId, remove) })
    return { ok: true as const }
  }
  return { ok: false as const, error: "Unsupported targetType" }
}

export async function assignTag(
  uid: string,
  input: { tagId: string; targetType: TagTargetType; targetId: string }
) {
  const tag = await ownedTag(uid, input.tagId)
  if (!tag) return { ok: false as const, error: "Tag not found" }
  const result = await applyTagToTarget(uid, tag.id!, input.targetType, input.targetId, false)
  if (!result.ok) return result
  return { ok: true as const, tagId: tag.id, targetType: input.targetType, targetId: input.targetId }
}

export async function removeTag(
  uid: string,
  input: { tagId: string; targetType: TagTargetType; targetId: string }
) {
  const tag = await ownedTag(uid, input.tagId)
  if (!tag) return { ok: false as const, error: "Tag not found" }
  const result = await applyTagToTarget(uid, tag.id!, input.targetType, input.targetId, true)
  if (!result.ok) return result
  return { ok: true as const, tagId: tag.id, targetType: input.targetType, targetId: input.targetId }
}

export async function mergeTags(
  uid: string,
  input: { sourceTagId: string; targetTagId: string }
) {
  const source = await ownedTag(uid, input.sourceTagId)
  const target = await ownedTag(uid, input.targetTagId)
  if (!source || !target) return { ok: false as const, error: "Tag not found" }
  if (source.id === target.id) return { ok: false as const, error: "Cannot merge a tag into itself" }
  const products = await listProductsByUser(uid)
  for (const product of products) {
    if ((product.tagIds || []).includes(source.id!)) {
      const next = uniqueIds(
        (product.tagIds || []).filter((id) => id !== source.id),
        target.id!
      )
      await updateProductDoc(product.id!, { tagIds: next })
    }
  }
  const baskets = await listWantBasketsByUser(uid)
  for (const basket of baskets) {
    if ((basket.tagIds || []).includes(source.id!)) {
      await updateWantBasketDoc(basket.id, {
        tagIds: uniqueIds(
          (basket.tagIds || []).filter((id) => id !== source.id),
          target.id!
        ),
      })
    }
  }
  const receipts = await listReceiptsByUser(uid)
  for (const receipt of receipts) {
    if ((receipt.tagIds || []).includes(source.id!)) {
      await updateReceiptDoc(receipt.id!, {
        tagIds: uniqueIds(
          (receipt.tagIds || []).filter((id) => id !== source.id),
          target.id!
        ),
      })
    }
  }
  await deleteTagDoc(source.id!)
  return { ok: true as const, tag: target, mergedFrom: source.id }
}

export async function searchByTag(
  uid: string,
  input: { tagId?: string; slug?: string; query?: string }
) {
  const tags = await listTagsByUser(uid)
  const tag =
    (input.tagId && tags.find((row) => row.id === input.tagId)) ||
    (input.slug && tags.find((row) => row.slug === tagSlug(input.slug || ""))) ||
    (input.query &&
      tags.find(
        (row) =>
          row.slug === tagSlug(input.query || "") ||
          row.displayName.toLowerCase().includes((input.query || "").toLowerCase())
      ))
  if (!tag) return { ok: false as const, error: "Tag not found" }
  const products = (await listProductsByUser(uid)).filter((product) =>
    (product.tagIds || []).includes(tag.id!)
  )
  const baskets = (await listWantBasketsByUser(uid)).filter((basket) =>
    (basket.tagIds || []).includes(tag.id!)
  )
  const receipts = (await listReceiptsByUser(uid)).filter((receipt) =>
    (receipt.tagIds || []).includes(tag.id!)
  )
  return {
    ok: true as const,
    tag,
    products: products.map((product: Product) => ({
      id: product.id,
      type: product.type,
      name: product.name,
      brand: product.brand,
    })),
    baskets: baskets.map((basket) => ({ id: basket.id, title: basket.title })),
    receipts: receipts.map((receipt) => ({
      id: receipt.id,
      storeName: receipt.storeName,
      receiptNumber: receipt.receiptNumber,
    })),
  }
}

export async function findTagByName(uid: string, name: string) {
  const slug = tagSlug(name)
  return (await listTagsByUser(uid)).find((tag) => tag.slug === slug) || null
}
