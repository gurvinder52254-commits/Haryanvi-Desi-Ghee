import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { SITE, gheeType, sizeKey, type Product } from "@/config/site";
import type {
  AffiliateClick,
  AffiliateCommission,
  AffiliateOrder,
  AffiliateProfile,
  AffiliateStats,
  OrderStatus,
  PublicAffiliateUser,
} from "./affiliate.server";

export type {
  AffiliateClick,
  AffiliateCommission,
  AffiliateOrder,
  AffiliateProfile,
  AffiliateStats,
  OrderStatus,
  PublicAffiliateUser,
};

export type AffiliateDashboardData = {
  expiresAt: number;
  user: PublicAffiliateUser;
  affiliate: AffiliateProfile;
  stats: AffiliateStats;
  products: Product[];
  orders: AffiliateOrder[];
  commissions: AffiliateCommission[];
  recentClicks: AffiliateClick[];
};

export type AffiliateTierId = "bronze" | "silver" | "gold";

export type AffiliateTierInfo = {
  id: AffiliateTierId;
  name: string;
  badge: string;
  salesLabel: string;
  minSales: number;
  rate: number;
  percent: number;
};

export const AFFILIATE_TIERS: AffiliateTierInfo[] = [
  { id: "bronze", name: "Bronze", badge: "🥉", salesLabel: "1–10 Sales", minSales: 0, rate: 0.1, percent: 10 },
  { id: "silver", name: "Silver", badge: "🥈", salesLabel: "11–20 Sales", minSales: 11, rate: 0.15, percent: 15 },
  { id: "gold", name: "Gold", badge: "🥇", salesLabel: "21+ Sales", minSales: 21, rate: 0.2, percent: 20 },
];

export const MAX_AFFILIATE_COMMISSION_PERCENT = 20;

export function rateForSaleNumber(saleNumber: number): number {
  if (saleNumber >= 21) return 0.2;
  if (saleNumber >= 11) return 0.15;
  return 0.1;
}

export function tierForSales(completedSales: number): {
  current: AffiliateTierInfo;
  next: AffiliateTierInfo | null;
  salesToNext: number;
  nextSaleRate: number;
} {
  const current =
    completedSales >= 21
      ? AFFILIATE_TIERS[2]!
      : completedSales >= 11
        ? AFFILIATE_TIERS[1]!
        : AFFILIATE_TIERS[0]!;
  const next =
    current.id === "bronze" ? AFFILIATE_TIERS[1]! : current.id === "silver" ? AFFILIATE_TIERS[2]! : null;
  const salesToNext = next ? Math.max(0, next.minSales - completedSales) : 0;
  return {
    current,
    next,
    salesToNext,
    nextSaleRate: rateForSaleNumber(completedSales + 1),
  };
}

const otpRequestSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").max(120),
});

const adminCreateSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80, "Name is too long."),
  email: z.string().trim().email("Please enter a valid email address.").max(120),
  phone: z.string().trim().max(20, "Phone number is too long.").optional().default(""),
  password: z.string().min(6, "Password must be at least 6 characters.").max(128),
});

const registerSchema = adminCreateSchema.extend({
  otp: z.string().trim().regex(/^\d{6}$/, "Please enter the 6-digit OTP."),
});

const loginSchema = z.object({
  email: z.string().trim().email("Please enter a valid email address.").max(120),
  password: z.string().min(1, "Please enter your password.").max(128),
});

const tokenSchema = z.object({
  token: z.string().min(10, "Session expired. Please log in again."),
});

const updateProfileSchema = z.object({
  token: z.string().min(10),
  name: z.string().trim().min(2, "Name must be at least 2 characters.").max(80),
  phone: z.string().trim().max(20).optional().default(""),
});

const clickSchema = z.object({
  ref: z.string().trim().min(3).max(24),
  productId: z.string().trim().max(40).optional(),
  path: z.string().trim().max(200),
});

const orderSchema = z.object({
  ref: z.string().trim().min(3).max(24),
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1).max(40),
        qty: z.number().int().min(1).max(99),
      }),
    )
    .min(1)
    .max(30),
  customerName: z.string().trim().max(80).default("Customer"),
  customerAddress: z.string().trim().max(300).optional().default(""),
  source: z.enum(["cart", "whatsapp", "direct"]).default("cart"),
});

async function requireAdmin() {
  const s = await import("./admin-session.server");
  s.requireAdmin();
}

export const requestAffiliateSignupOtp = createServerFn({ method: "POST" })
  .validator((input: unknown) => otpRequestSchema.parse(input))
  .handler(async ({ data }) => {
    const s = await import("./affiliate.server");
    return s.requestSignupOtp(data);
  });

export const affiliateRegister = createServerFn({ method: "POST" })
  .validator((input: unknown) => registerSchema.parse(input))
  .handler(async ({ data }) => {
    const s = await import("./affiliate.server");
    return s.registerAffiliate(data);
  });

export const affiliateLogin = createServerFn({ method: "POST" })
  .validator((input: unknown) => loginSchema.parse(input))
  .handler(async ({ data }) => {
    const s = await import("./affiliate.server");
    return s.loginAffiliate(data);
  });

export const getAffiliateDashboard = createServerFn({ method: "POST" })
  .validator((input: unknown) => tokenSchema.parse(input))
  .handler(async ({ data }): Promise<AffiliateDashboardData> => {
    const s = await import("./affiliate.server");
    return s.getDashboardData(data.token);
  });

export const updateAffiliateProfile = createServerFn({ method: "POST" })
  .validator((input: unknown) => updateProfileSchema.parse(input))
  .handler(async ({ data }) => {
    const s = await import("./affiliate.server");
    return s.updateProfile(data.token, { name: data.name, phone: data.phone });
  });

export const trackAffiliateClick = createServerFn({ method: "POST" })
  .validator((input: unknown) => clickSchema.parse(input))
  .handler(async ({ data }) => {
    const s = await import("./affiliate.server");
    return s.recordClick(data);
  });

export const recordAffiliateOrder = createServerFn({ method: "POST" })
  .validator((input: unknown) => orderSchema.parse(input))
  .handler(async ({ data }) => {
    const s = await import("./affiliate.server");
    return s.createReferredOrder(data);
  });

export const adminListAffiliateData = createServerFn({ method: "GET" }).handler(async () => {
  await requireAdmin();
  const s = await import("./affiliate.server");
  return s.adminGetAffiliateOverview();
});

export const adminCreateAffiliate = createServerFn({ method: "POST" })
  .validator((input: unknown) => adminCreateSchema.parse(input))
  .handler(async ({ data }) => {
    await requireAdmin();
    const s = await import("./affiliate.server");
    return s.adminCreateAffiliate(data);
  });

export const adminUpdateAffiliateEmail = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        userId: z.string().trim().min(1).max(60),
        email: z.string().trim().email("Please enter a valid email address.").max(120),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const s = await import("./affiliate.server");
    return s.adminUpdateAffiliateEmail(data.userId, data.email);
  });

export const adminUpdateAffiliateOrderStatus = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        orderId: z.string().trim().min(1).max(60),
        status: z.enum(["pending", "completed", "cancelled", "refunded"]),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const s = await import("./affiliate.server");
    return s.updateOrderStatus(data.orderId, data.status);
  });

export const adminMarkAffiliateCommissionPaid = createServerFn({ method: "POST" })
  .validator((input: unknown) =>
    z
      .object({
        commissionId: z.string().trim().min(1).max(60),
        paid: z.boolean(),
      })
      .parse(input),
  )
  .handler(async ({ data }) => {
    await requireAdmin();
    const s = await import("./affiliate.server");
    return s.markCommissionPaid(data.commissionId, data.paid);
  });

// ---------- client-side token & link helpers ----------

export const AFFILIATE_TOKEN_KEY = "hdg_affiliate_token_v1";
export const AFFILIATE_TOKEN_EXP_KEY = "hdg_affiliate_token_exp_v1";

function decodeTokenExp(token: string): number | null {
  try {
    const body = token.split(".")[0];
    if (!body) return null;
    const b64 = body.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(body.length / 4) * 4, "=");
    const json = atob(b64);
    const parsed = JSON.parse(json) as { exp?: unknown };
    return typeof parsed.exp === "number" ? parsed.exp : null;
  } catch {
    return null;
  }
}

export function saveAffiliateToken(token: string, expiresAt?: number) {
  if (typeof window === "undefined") return;
  try {
    const exp = expiresAt ?? decodeTokenExp(token) ?? Date.now() + 30 * 24 * 60 * 60 * 1000;
    window.localStorage.setItem(AFFILIATE_TOKEN_KEY, token);
    window.localStorage.setItem(AFFILIATE_TOKEN_EXP_KEY, String(exp));
  } catch {
    // Ignore storage errors in private mode.
  }
}

export function clearAffiliateToken() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(AFFILIATE_TOKEN_KEY);
    window.localStorage.removeItem(AFFILIATE_TOKEN_EXP_KEY);
  } catch {
    // Ignore
  }
}

/** Returns a valid non-expired token from localStorage, or null if missing/expired. */
export function getValidAffiliateToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const token = window.localStorage.getItem(AFFILIATE_TOKEN_KEY);
    if (!token) return null;
    const storedExp = Number(window.localStorage.getItem(AFFILIATE_TOKEN_EXP_KEY) || "0");
    const decodedExp = decodeTokenExp(token);
    const exp = decodedExp ?? storedExp;
    if (!exp || exp <= Date.now()) {
      clearAffiliateToken();
      return null;
    }
    return token;
  } catch {
    return null;
  }
}

function linkOrigin(): string {
  if (typeof window !== "undefined" && /^(localhost|127\.0\.0\.1)$/i.test(window.location.hostname)) {
    return window.location.origin;
  }
  return SITE.url;
}

export function buildAffiliateHomeLink(code: string): string {
  return `${linkOrigin()}/?ref=${encodeURIComponent(code)}`;
}

export function buildAffiliateProductLink(code: string, product: Product): string {
  const slug = gheeType(product.type).slug;
  return `${linkOrigin()}/products/${slug}?size=${encodeURIComponent(sizeKey(product))}&product=${encodeURIComponent(product.id)}&ref=${encodeURIComponent(code)}`;
}
