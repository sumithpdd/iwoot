import { vi } from "vitest"
import type { Product } from "@/lib/types/product"

/**
 * Shared repository mock surface for domain unit tests.
 * Import this module's spies after `vi.mock("@/lib/server/repositories/products.repository")`.
 */
export function createProductsRepositoryMock() {
  return {
    getProductById: vi.fn<(id: string) => Promise<Product | null>>(),
    listProductsByUser: vi.fn<
      (uid: string, type?: "want" | "have") => Promise<Product[]>
    >(),
    updateProductDoc: vi.fn<(id: string, patch: Record<string, unknown>) => Promise<void>>(),
    createProductDoc: vi.fn<(doc: unknown) => Promise<string>>(),
  }
}

export type ProductsRepositoryMock = ReturnType<
  typeof createProductsRepositoryMock
>
