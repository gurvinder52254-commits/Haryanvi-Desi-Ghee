import { createServerFn } from "@tanstack/react-start";
import { createContext, useContext } from "react";
import { z } from "zod";
import { PRODUCTS, visibleCategories, type CategoryVisibility, type PriceOverrides } from "@/config/site";

const priceEntrySchema = z.object({
  mrp: z.number().int().min(1, "MRP must be at least ₹1.").max(1_000_000, "MRP is too high."),
  discount: z.number().int().min(0, "Discount must be 0–90%.").max(90, "Discount must be 0–90%.").optional(),
  inStock: z.boolean().optional(),
});

const savePricesSchema = z.object({
  updates: z.record(z.string(), priceEntrySchema),
});

const resetPriceSchema = z.object({
  id: z.string().optional(),
});

const categoryToggleSchema = z.object({
  id: z.enum(["cow", "buffalo", "oil", "atta"]),
  enabled: z.boolean(),
});

async function requireAdmin() {
  const s = await import("./admin-session.server");
  s.requireAdmin();
}

export const getProductPrices = createServerFn({ method: "GET" }).handler(async (): Promise<PriceOverrides> => {
  const s = await import("./product-prices.server");
  return s.readPriceOverrides();
});

export const adminGetProductPrices = createServerFn({ method: "GET" }).handler(async (): Promise<PriceOverrides> => {
  await requireAdmin();
  const s = await import("./product-prices.server");
  return s.readPriceOverrides();
});

export const adminSaveProductPrices = createServerFn({ method: "POST" })
  .validator((input: unknown) => {
    const parsed = savePricesSchema.parse(input);
    for (const id of Object.keys(parsed.updates)) {
      if (!PRODUCTS.some((p) => p.id === id)) throw new Error(`Unknown product: ${id}`);
    }
    return parsed;
  })
  .handler(async ({ data }): Promise<PriceOverrides> => {
    await requireAdmin();
    const s = await import("./product-prices.server");
    return s.savePriceOverrides(data.updates);
  });

export const adminResetProductPrice = createServerFn({ method: "POST" })
  .validator((input: unknown) => resetPriceSchema.parse(input))
  .handler(async ({ data }): Promise<PriceOverrides> => {
    await requireAdmin();
    const s = await import("./product-prices.server");
    return s.resetPriceOverride(data.id);
  });

export const getCategoryVisibility = createServerFn({ method: "GET" }).handler(async (): Promise<CategoryVisibility> => {
  const s = await import("./product-prices.server");
  return s.readCategoryVisibility();
});

export const adminGetCategoryVisibility = createServerFn({ method: "GET" }).handler(async (): Promise<CategoryVisibility> => {
  await requireAdmin();
  const s = await import("./product-prices.server");
  return s.readCategoryVisibility();
});

export const adminSetCategoryVisibility = createServerFn({ method: "POST" })
  .validator((input: unknown) => categoryToggleSchema.parse(input))
  .handler(async ({ data }): Promise<CategoryVisibility> => {
    await requireAdmin();
    const s = await import("./product-prices.server");
    return s.saveCategoryVisibility(data.id, data.enabled);
  });

type ProductPricesContextValue = {
  overrides: PriceOverrides;
  setOverrides: (next: PriceOverrides) => void;
  categories: CategoryVisibility;
  setCategories: (next: CategoryVisibility) => void;
};

export const ProductPricesContext = createContext<ProductPricesContextValue>({
  overrides: {},
  setOverrides: () => {},
  categories: {},
  setCategories: () => {},
});

export function useProductOverrides(): PriceOverrides {
  return useContext(ProductPricesContext).overrides;
}

export function useCategoryVisibility(): CategoryVisibility {
  return useContext(ProductPricesContext).categories;
}

export function useVisibleCategories() {
  return visibleCategories(useCategoryVisibility());
}

export function useProductPricesController() {
  return useContext(ProductPricesContext);
}
