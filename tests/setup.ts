/**
 * Global Vitest setup for IWOOT unit tests.
 * Keep this light — prefer per-file mocks over global stubs.
 */

import { afterEach, vi } from "vitest"

afterEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
})
