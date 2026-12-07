import atta10kg from "@/assets/atta-10kg.jpg";
import atta5kg from "@/assets/atta-5kg.jpg";
import attaFront from "@/assets/atta-front.jpg";
import buffaloGhee5kg from "@/assets/buffalo-ghee-5kg.png";
import buffaloGheeJar from "@/assets/buffalo-ghee-jar.png";
import cowGhee5kg from "@/assets/cow-ghee-5kg.png";
import cowGheeJar from "@/assets/cow-ghee-jar.png";
import oil5lJug from "@/assets/mustard-oil-5l-jug.png";
import oilBottle from "@/assets/mustard-oil-bottle.png";
import { SITE, type GheeType } from "@/config/site";

// Product photo for each product type. Replace the imports above when you have
// a real photo of each product.
const IMAGES: Record<GheeType, string> = { cow: cowGheeJar, buffalo: buffaloGheeJar, oil: oilBottle, atta: attaFront };

// Optional photo for one pack size (product id from PRODUCTS in config/site.ts).
// Sizes not listed here use the product type's photo above.
const SIZE_IMAGES: Record<string, string> = {
  "5kg": cowGhee5kg,
  "buffalo-5kg": buffaloGhee5kg,
  "oil-5l": oil5lJug,
};

// Optional back-of-pack / nutrition photo for a specific pack size.
const BACK_IMAGES: Record<string, string> = {
  "atta-5kg": atta5kg,
  "atta-10kg": atta10kg,
};

export function productImage(type: GheeType, productId?: string) {
  return (productId ? SIZE_IMAGES[productId] : undefined) ?? IMAGES[type];
}

export function productBackImage(productId?: string) {
  return productId ? BACK_IMAGES[productId] : undefined;
}

/** Full https:// address of a site file, as Google and social apps need. */
export function absoluteUrl(path: string) {
  return /^https?:\/\//.test(path) ? path : `${SITE.url}${path.startsWith("/") ? "" : "/"}${path}`;
}
