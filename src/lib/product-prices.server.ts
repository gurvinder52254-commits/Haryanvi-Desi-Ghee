// Server-only storage for admin-edited product prices.
// Import only with `await import(...)` inside server handlers.
import fs from "node:fs/promises";
import path from "node:path";
import { PRODUCTS, discountFor, inStock, type PriceOverride, type PriceOverrides } from "@/config/site";

function storePath() {
  return process.env["PRODUCT_PRICES_FILE"] || path.join(process.cwd(), "data", "product-prices.json");
}

let writeQueue: Promise<unknown> = Promise.resolve();
function queued<T>(fn: () => Promise<T>) {
  const run = writeQueue.then(fn);
  writeQueue = run.catch(() => undefined);
  return run;
}

function cleanOverride(id: string, raw: unknown): PriceOverride | null {
  const base = PRODUCTS.find((p) => p.id === id);
  if (!base || !raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const mrp = Math.round(Number(r["mrp"]));
  if (!Number.isFinite(mrp) || mrp < 1 || mrp > 1_000_000) return null;

  const out: PriceOverride = { mrp };
  if (r["discount"] !== undefined && r["discount"] !== null) {
    const d = Math.round(Number(r["discount"]));
    if (Number.isFinite(d) && d >= 0 && d <= 90) out.discount = d;
  }
  if (typeof r["inStock"] === "boolean") {
    out.inStock = r["inStock"];
  }

  const sameMrp = out.mrp === base.mrp;
  const sameDiscount = (out.discount ?? discountFor(base)) === discountFor(base);
  const sameStock = (out.inStock ?? inStock(base)) === inStock(base);
  if (sameMrp && sameDiscount && sameStock) return null;
  return out;
}

export async function readPriceOverrides(): Promise<PriceOverrides> {
  try {
    const raw = JSON.parse(await fs.readFile(storePath(), "utf8"));
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
    const out: PriceOverrides = {};
    for (const [id, val] of Object.entries(raw as Record<string, unknown>)) {
      const cleaned = cleanOverride(id, val);
      if (cleaned) out[id] = cleaned;
    }
    return out;
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return {};
    console.error("Failed to read product prices", err);
    return {};
  }
}

async function writePriceOverrides(overrides: PriceOverrides) {
  const file = storePath();
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(overrides, null, 2), "utf8");
  await fs.rename(tmp, file);
}

export function savePriceOverrides(updates: Record<string, PriceOverride>): Promise<PriceOverrides> {
  return queued(async () => {
    const current = await readPriceOverrides();
    const next: PriceOverrides = { ...current };
    for (const [id, val] of Object.entries(updates)) {
      if (!PRODUCTS.some((p) => p.id === id)) {
        throw new Error(`Unknown product: ${id}`);
      }
      const cleaned = cleanOverride(id, val);
      if (cleaned) next[id] = cleaned;
      else delete next[id];
    }
    await writePriceOverrides(next);
    return next;
  });
}

export function resetPriceOverride(id?: string): Promise<PriceOverrides> {
  return queued(async () => {
    if (!id) {
      await writePriceOverrides({});
      return {};
    }
    const current = await readPriceOverrides();
    const next = { ...current };
    delete next[id];
    await writePriceOverrides(next);
    return next;
  });
}
