import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { PRODUCTS, discountedPrice, resolveProducts } from "@/config/site";
import { readPriceOverrides, resetPriceOverride, savePriceOverrides } from "@/lib/product-prices.server";

describe("Product price overrides", () => {
  let tmpDir = "";

  afterEach(async () => {
    delete process.env["PRODUCT_PRICES_FILE"];
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true });
      tmpDir = "";
    }
  });

  it("applies MRP, discount, and stock overrides via resolveProducts", () => {
    const resolved = resolveProducts({
      "atta-5kg": { mrp: 300, discount: 10, inStock: false },
    });
    const atta5 = resolved.find((p) => p.id === "atta-5kg");
    expect(atta5?.mrp).toBe(300);
    expect(atta5?.discount).toBe(10);
    expect(atta5?.inStock).toBe(false);
    expect(atta5 && discountedPrice(atta5)).toBe(270);

    const unchanged = resolved.find((p) => p.id === "1kg");
    const base = PRODUCTS.find((p) => p.id === "1kg");
    expect(unchanged?.mrp).toBe(base?.mrp);
  });

  it("persists, drops matching-default overrides, and resets on disk", async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "hdg-prices-"));
    process.env["PRODUCT_PRICES_FILE"] = path.join(tmpDir, "product-prices.json");

    expect(await readPriceOverrides()).toEqual({});

    const saved = await savePriceOverrides({
      "bajra-atta-2kg": { mrp: 150, discount: 25, inStock: true },
      "1kg": { mrp: 2500, discount: 20, inStock: true },
    });
    expect(saved["bajra-atta-2kg"]).toEqual({ mrp: 150, discount: 25, inStock: true });
    expect(saved["1kg"]).toEqual({ mrp: 2500, discount: 20, inStock: true });
    expect(await readPriceOverrides()).toEqual(saved);

    // Saving back the exact default removes the override entry.
    const afterDefault = await savePriceOverrides({
      "bajra-atta-2kg": { mrp: 115, discount: 30, inStock: true },
    });
    expect(afterDefault["bajra-atta-2kg"]).toBeUndefined();
    expect(afterDefault["1kg"]).toBeDefined();

    const afterReset = await resetPriceOverride("1kg");
    expect(afterReset).toEqual({});
  });
});
