import buffaloGhee5kg from "@/assets/buffalo-ghee-5kg.png";
import buffaloGheeJar from "@/assets/buffalo-ghee-jar.png";
import cowGhee5kg from "@/assets/cow-ghee-5kg.png";
import cowGheeJar from "@/assets/cow-ghee-jar.png";
import oil1l from "@/assets/mustard-oil-1l.jpg";
import oil2l from "@/assets/mustard-oil-2l.jpg";
import oil5l from "@/assets/mustard-oil-5l.jpg";
import { SITE, type GheeType } from "@/config/site";

// Product photo for each product type. Replace the imports above when you have
// a real photo of each product.
const IMAGES: Record<GheeType, string> = { cow: cowGheeJar, buffalo: buffaloGheeJar, oil: oil1l };

// Optional photo for one pack size (product id from PRODUCTS in config/site.ts).
// Sizes not listed here use the product type's photo above.
const SIZE_IMAGES: Record<string, string> = {
  "5kg": cowGhee5kg,
  "buffalo-5kg": buffaloGhee5kg,
  "oil-1l": oil1l,
  "oil-2l": oil2l,
  "oil-5l": oil5l,
};

export function productImage(type: GheeType, productId?: string) {
  return (productId ? SIZE_IMAGES[productId] : undefined) ?? IMAGES[type];
}

/** Full https:// address of a site file, as Google and social apps need. */
export function absoluteUrl(path: string) {
  return /^https?:\/\//.test(path) ? path : `${SITE.url}${path.startsWith("/") ? "" : "/"}${path}`;
}
