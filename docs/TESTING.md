# IWOOT unit testing

## Goals

1. Keep domain logic **testable without Firebase** (mock repositories / Storage).
2. Lock **architecture guidelines** (one matcher, one tool surface, sanitize writes, ownership checks).
3. Keep tests **separate from app source** under `tests/`.

## Layout

```
tests/
  setup.ts                 # global Vitest hooks
  fixtures/                # shared product fixtures
  mocks/                   # reusable mock factories
  unit/
    utils/                 # pure helpers
    server/
      resale/              # domain (have/inventory/media)
      ai/                  # shared chat/MCP handlers
```

| Piece | Location |
|-------|----------|
| Runner | Vitest (`vitest.config.ts`) |
| Setup | `tests/setup.ts` |
| Fixtures | `tests/fixtures/` |
| Shared mocks | `tests/mocks/` |
| Unit tests | `tests/unit/**/*.test.ts` |

```bash
npm test              # vitest run
npm run test:watch    # vitest
npm run test:coverage # coverage for utils + resale + handlers
```

## What to unit-test

| Layer | Test? | How |
|-------|-------|-----|
| `lib/utils/*` | Yes | Pure functions, no mocks |
| `lib/server/resale/*` | Yes | Mock `*.repository` + Storage |
| `lib/server/ai/inventory-tool-handlers.ts` | Yes | Mock domain modules / repos; assert tool surface + ownership |
| `lib/validators/*` | Yes | Pure validation |
| `app/api/*` | Later | Prefer route integration under `tests/integration/` |
| React components | Later | Only when logic is non-trivial |

## Guidelines under test

Aligned with `docs/ARCHITECTURE.md` and skill `iwoot-architecture`:

1. **One fuzzy matcher** — always `matchOwnedProduct` (`lib/utils/match-owned-product.ts`).
2. **One tool surface** — chat + MCP call `createInventoryToolHandlers`; do not fork tool logic.
3. **No Firestore `undefined`** — `pickDefined` / `stripUndefinedDeep` on writes.
4. **Ownership** — wrong `userId` → not found / forbidden; never leak another user’s product.
5. **Omit unknowns** — do not invent `priceBought` (use `priceBoughtUnknown` for contract handsets).
6. **Media privacy** — documents default private; SSRF blocked for remote fetches.
7. **Partial updates** — omitted fields must not overwrite existing data with null/empty.

## Writing a domain test

Place new files under `tests/unit/...` mirroring the source area (e.g. `lib/server/resale/x.ts` → `tests/unit/server/resale/x.test.ts`).

```ts
import { beforeEach, describe, expect, it, vi } from "vitest"
import { makeHaveProduct, TEST_UID } from "@/tests/fixtures/products"

vi.mock("@/lib/server/repositories/products.repository", () => ({
  getProductById: vi.fn(),
  listProductsByUser: vi.fn(),
  updateProductDoc: vi.fn(),
  createProductDoc: vi.fn(),
}))

import { getProductById } from "@/lib/server/repositories/products.repository"
import { archiveProduct } from "@/lib/server/resale/product-inventory"

describe("archiveProduct", () => {
  beforeEach(() => vi.clearAllMocks())

  it("rejects other users", async () => {
    vi.mocked(getProductById).mockResolvedValue(
      makeHaveProduct({ id: "p1", userId: "someone_else" })
    )
    await expect(archiveProduct(TEST_UID, { productId: "p1" })).resolves.toEqual({
      ok: false,
      error: "Product not found",
    })
  })
})
```

## Do not

- Put `*.test.ts` next to production source under `lib/` or `app/`.
- Call live Firestore / Storage / production MCP from unit tests.
- Commit secrets, service accounts, or real receipt/product binaries.
- Duplicate product matchers or a second inventory-tool registry in tests “for convenience”.
- Snapshot entire MCP JSON payloads unless the contract is intentional.

## Coverage focus (unit)

Prefer meaningful assertions over chasing 100%:

- Create / partial update / duplicate detection (`have-products`)
- Search / link / archive / ownership (`product-inventory`)
- Sanitize + media metadata (`firestore-sanitize`, `product-images`)
- SSRF (`ssrf`)
- Shared handler tool names + unauthorized `get_product` (`inventory-tool-handlers`)
- Grocery FX conversion, category history, and receipt validators (`grocery-history`, `groceries`, `receipt.validator`)
