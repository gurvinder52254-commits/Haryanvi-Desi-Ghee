// Server-only affiliate storage, password hashing, OTP verification, 30-day HMAC tokens,
// click/order tracking, and tiered (10% / 15% / 20%) commission calculation.
// Import only via dynamic `await import(...)` inside server handlers.
import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { getRequestIP } from "@tanstack/react-start/server";
import { PRODUCTS, applyPriceOverride, discountedPrice, isCategoryVisible, resolveProducts, type Product } from "@/config/site";
import { rateForSaleNumber } from "./affiliate";
import { dataPath } from "./data-dir.server";
import { readCategoryVisibility, readPriceOverrides } from "./product-prices.server";

export const TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days
export const OTP_TTL_MS = 15 * 60 * 1000; // 15 minutes
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;

export type OrderStatus = "pending" | "completed" | "cancelled" | "refunded";
export type CommissionStatus = "pending" | "approved" | "paid" | "void";

export type AffiliateUserRecord = {
  id: string;
  name: string;
  email: string;
  phone: string;
  passwordHash: string;
  createdAt: string;
};

export type PublicAffiliateUser = Omit<AffiliateUserRecord, "passwordHash">;

export type AffiliateProfile = {
  id: string;
  userId: string;
  code: string;
  createdAt: string;
};

export type AffiliateClick = {
  id: string;
  affiliateId: string;
  affiliateCode: string;
  productId?: string;
  path: string;
  createdAt: string;
};

export type AffiliateOrderItem = {
  productId: string;
  productName: string;
  weight: string;
  qty: number;
  unitPrice: number;
  lineTotal: number;
};

export type AffiliateOrder = {
  id: string;
  affiliateId: string;
  affiliateCode: string;
  userId: string;
  items: AffiliateOrderItem[];
  orderTotal: number;
  commissionRate: number;
  status: OrderStatus;
  customerName: string;
  customerAddress: string;
  source: "cart" | "whatsapp" | "direct";
  createdAt: string;
  updatedAt: string;
};

export type AffiliateCommission = {
  id: string;
  orderId: string;
  affiliateId: string;
  affiliateCode: string;
  userId: string;
  orderTotal: number;
  rate: number;
  amount: number;
  status: CommissionStatus;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
};

export type AffiliateStats = {
  totalClicks: number;
  totalOrders: number;
  successfulSales: number;
  totalCommissionEarned: number;
  pendingCommission: number;
  paidCommission: number;
  awaitingConfirmationCommission: number;
};

export type SignupOtpRecord = {
  email: string;
  otpHash: string;
  expiresAt: number;
  createdAt: number;
  attempts: number;
};

// ---------- file storage ----------

function dataDir() {
  return process.env["AFFILIATE_DATA_DIR"] || dataPath("affiliate");
}

function filePath(name: string) {
  return path.join(dataDir(), name);
}

let writeQueue: Promise<unknown> = Promise.resolve();
function queued<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeQueue.then(fn);
  writeQueue = run.catch(() => undefined);
  return run;
}

async function readJsonArray<T>(filename: string): Promise<T[]> {
  try {
    const text = (await fs.readFile(filePath(filename), "utf8")).trim();
    if (!text) return [];
    const raw = JSON.parse(text);
    return Array.isArray(raw) ? (raw as T[]) : [];
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
}

async function writeJsonFile(filename: string, data: unknown) {
  const target = filePath(filename);
  await fs.mkdir(path.dirname(target), { recursive: true });
  const tmp = `${target}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, JSON.stringify(data, null, 2), "utf8");
  await fs.rename(tmp, target);
}

async function loadVisibleProducts(): Promise<Product[]> {
  const [overrides, visibility] = await Promise.all([readPriceOverrides(), readCategoryVisibility()]);
  return resolveProducts(overrides).filter((p) => isCategoryVisible(p.type, visibility));
}

async function syncProductsJson(): Promise<Product[]> {
  const list = (await loadVisibleProducts()).map((p) => ({
    ...p,
    sellingPrice: discountedPrice(p),
  }));
  await writeJsonFile("products.json", list);
  return list;
}

// ---------- password & token security ----------

let cachedSecret: string | undefined;
async function getTokenSecret(): Promise<string> {
  const fromEnv =
    process.env["AFFILIATE_SESSION_SECRET"] ||
    process.env["ADMIN_SESSION_SECRET"] ||
    process.env["ADMIN_PASSWORD"];
  if (fromEnv) return fromEnv;
  if (cachedSecret) return cachedSecret;
  const secretFile = filePath(".token-secret");
  try {
    const existing = (await fs.readFile(secretFile, "utf8")).trim();
    if (existing.length >= 32) {
      cachedSecret = existing;
      return existing;
    }
  } catch {
    // Generate once below.
  }
  const generated = crypto.randomBytes(32).toString("hex");
  await fs.mkdir(path.dirname(secretFile), { recursive: true });
  await fs.writeFile(secretFile, generated, { encoding: "utf8", mode: 0o600 });
  cachedSecret = generated;
  return generated;
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(":");
  if (!salt || !expectedHex) return false;
  const actual = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

export type TokenPayload = {
  uid: string;
  aid: string;
  code: string;
  iat: number;
  exp: number;
};

async function signToken(payload: TokenPayload): Promise<string> {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const secret = await getTokenSecret();
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export async function verifyAffiliateToken(token: string): Promise<{
  payload: TokenPayload;
  user: PublicAffiliateUser;
  affiliate: AffiliateProfile;
}> {
  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error("Invalid session token. Please log in again.");
  }
  const [body, sig] = parts;
  const secret = await getTokenSecret();
  const expectedSig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  const a = Buffer.from(sig, "utf8");
  const b = Buffer.from(expectedSig, "utf8");
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new Error("Invalid session token. Please log in again.");
  }

  let payload: TokenPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as TokenPayload;
  } catch {
    throw new Error("Malformed session token. Please log in again.");
  }

  if (!payload.uid || !payload.aid || !payload.exp || payload.exp <= Date.now()) {
    throw new Error("Session expired. Please log in again.");
  }

  const [users, affiliates] = await Promise.all([
    readJsonArray<AffiliateUserRecord>("users.json"),
    readJsonArray<AffiliateProfile>("affiliates.json"),
  ]);
  const user = users.find((u) => u.id === payload.uid);
  const affiliate = affiliates.find((aff) => aff.id === payload.aid && aff.userId === payload.uid);
  if (!user || !affiliate) {
    throw new Error("Account not found. Please log in again.");
  }
  const { passwordHash: _, ...publicUser } = user;
  return { payload, user: publicUser, affiliate };
}

// ---------- rate limiting ----------

const authAttempts = new Map<string, { count: number; first: number; last: number }>();
function checkAuthRateLimit() {
  let ip = "unknown";
  try {
    ip = getRequestIP({ xForwardedFor: true }) || "unknown";
  } catch {
    ip = "test";
  }
  if (ip === "test") return;
  const now = Date.now();
  const old = authAttempts.get(ip);
  if (old && now - old.first > 15 * 60 * 1000) authAttempts.delete(ip);
  const cur = authAttempts.get(ip);
  if (cur && (cur.count >= 15 || now - cur.last < 1000)) {
    throw new Error("Too many attempts. Please wait a minute and try again.");
  }
  return {
    fail: () => authAttempts.set(ip, { count: (cur?.count ?? 0) + 1, first: cur?.first ?? now, last: now }),
    clear: () => authAttempts.delete(ip),
  };
}

// ---------- ID / code helpers ----------

function nextAffiliateCode(affiliates: AffiliateProfile[]): string {
  const maxNum = affiliates.reduce((max, a) => {
    const m = /^AFF(\d+)$/i.exec(a.code);
    return m ? Math.max(max, Number(m[1])) : max;
  }, 1024);
  return `AFF${maxNum + 1}`;
}

function publicUserOf(u: AffiliateUserRecord): PublicAffiliateUser {
  const { passwordHash: _, ...rest } = u;
  return rest;
}

// ---------- auth & OTP operations ----------

async function hashOtp(email: string, otp: string): Promise<string> {
  const secret = await getTokenSecret();
  return crypto.createHmac("sha256", secret).update(`otp:${email}:${otp}`).digest("hex");
}

function safeEqualHex(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, "hex");
  const b = Buffer.from(bHex, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function requestSignupOtp(input: { email: string; skipCooldown?: boolean }) {
  const rl = checkAuthRateLimit();
  const email = input.email.trim().toLowerCase();

  return queued(async () => {
    const users = await readJsonArray<AffiliateUserRecord>("users.json");
    if (users.some((u) => u.email === email)) {
      rl?.fail();
      throw new Error("An account with this email already exists.");
    }

    const now = Date.now();
    const otps = (await readJsonArray<SignupOtpRecord>("otps.json")).filter((o) => o.expiresAt > now);
    const existing = otps.find((o) => o.email === email);
    if (!input.skipCooldown && existing && now - existing.createdAt < OTP_RESEND_COOLDOWN_MS) {
      const waitSec = Math.ceil((OTP_RESEND_COOLDOWN_MS - (now - existing.createdAt)) / 1000);
      throw new Error(`Please wait ${waitSec}s before requesting another OTP.`);
    }

    const otpCode = crypto.randomInt(100000, 1000000).toString();
    const expiresAt = now + OTP_TTL_MS;
    const otpHash = await hashOtp(email, otpCode);
    const nextOtps = otps.filter((o) => o.email !== email);
    nextOtps.push({ email, otpHash, expiresAt, createdAt: now, attempts: 0 });
    await writeJsonFile("otps.json", nextOtps);
    rl?.clear();

    const expiryTime = new Date(expiresAt).toLocaleTimeString("en-IN", {
      hour: "2-digit",
      minute: "2-digit",
    });

    const serviceId = process.env["EMAILJS_SERVICE_ID"] || process.env["VITE_EMAILJS_SERVICE_ID"];
    const templateId = process.env["EMAILJS_TEMPLATE_ID"] || process.env["VITE_EMAILJS_TEMPLATE_ID"] || "template_xv6pw2p";
    const publicKey = process.env["EMAILJS_PUBLIC_KEY"] || process.env["VITE_EMAILJS_PUBLIC_KEY"];
    const privateKey = process.env["EMAILJS_PRIVATE_KEY"];

    if (serviceId && publicKey && privateKey) {
      const resp = await fetch("https://api.emailjs.com/api/v1.0/email/send", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          service_id: serviceId,
          template_id: templateId,
          user_id: publicKey,
          accessToken: privateKey,
          template_params: { email, passcode: otpCode, time: expiryTime },
        }),
      });
      if (!resp.ok) {
        throw new Error("Could not send OTP email. Please try again.");
      }
      return { sentByServer: true as const, expiresAt, expiryTime };
    }

    return { sentByServer: false as const, otpCode, expiresAt, expiryTime };
  });
}

async function createAffiliateRecords(input: { name: string; email: string; phone?: string; password: string }) {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();
  const phone = (input.phone ?? "").trim();

  const users = await readJsonArray<AffiliateUserRecord>("users.json");
  if (users.some((u) => u.email === email)) {
    throw new Error("An account with this email already exists.");
  }

  const affiliates = await readJsonArray<AffiliateProfile>("affiliates.json");
  const now = new Date().toISOString();
  const userId = `USR-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const affiliateId = `AFID-${crypto.randomBytes(4).toString("hex").toUpperCase()}`;
  const code = nextAffiliateCode(affiliates);

  const user: AffiliateUserRecord = {
    id: userId,
    name,
    email,
    phone,
    passwordHash: hashPassword(input.password),
    createdAt: now,
  };
  const affiliate: AffiliateProfile = {
    id: affiliateId,
    userId,
    code,
    createdAt: now,
  };

  users.push(user);
  affiliates.push(affiliate);
  await writeJsonFile("users.json", users);
  await writeJsonFile("affiliates.json", affiliates);
  await syncProductsJson();

  return { user, affiliate };
}

export async function adminCreateAffiliate(input: { name: string; email: string; phone?: string; password: string }) {
  return queued(async () => {
    const { user, affiliate } = await createAffiliateRecords(input);
    return { user: publicUserOf(user), affiliate };
  });
}

export async function registerAffiliate(input: {
  name: string;
  email: string;
  phone?: string;
  password: string;
  otp: string;
}) {
  return queued(async () => {
    const email = input.email.trim().toLowerCase();
    const otp = input.otp.trim();

    const users = await readJsonArray<AffiliateUserRecord>("users.json");
    if (users.some((u) => u.email === email)) {
      throw new Error("An account with this email already exists.");
    }

    const nowMs = Date.now();
    const otps = await readJsonArray<SignupOtpRecord>("otps.json");
    const otpIdx = otps.findIndex((o) => o.email === email);
    if (otpIdx === -1) {
      throw new Error("Please request an email OTP first.");
    }
    const record = otps[otpIdx]!;
    if (record.expiresAt <= nowMs) {
      await writeJsonFile("otps.json", otps.filter((o) => o.email !== email && o.expiresAt > nowMs));
      throw new Error("OTP has expired. Please request a new OTP.");
    }
    if (record.attempts >= OTP_MAX_ATTEMPTS) {
      await writeJsonFile("otps.json", otps.filter((o) => o.email !== email && o.expiresAt > nowMs));
      throw new Error("Too many wrong OTP attempts. Please request a new OTP.");
    }
    const submittedHash = await hashOtp(email, otp);
    if (!safeEqualHex(submittedHash, record.otpHash)) {
      otps[otpIdx] = { ...record, attempts: record.attempts + 1 };
      await writeJsonFile("otps.json", otps);
      throw new Error("Galat OTP! Dobara check karein.");
    }

    await writeJsonFile("otps.json", otps.filter((o) => o.email !== email && o.expiresAt > nowMs));

    const { user, affiliate } = await createAffiliateRecords(input);

    const iat = Date.now();
    const exp = iat + TOKEN_TTL_MS;
    const token = await signToken({ uid: user.id, aid: affiliate.id, code: affiliate.code, iat, exp });

    return { token, expiresAt: exp, user: publicUserOf(user), affiliate };
  });
}

export async function loginAffiliate(input: { email: string; password: string }) {
  const rl = checkAuthRateLimit();
  const email = input.email.trim().toLowerCase();

  const [users, affiliates] = await Promise.all([
    readJsonArray<AffiliateUserRecord>("users.json"),
    readJsonArray<AffiliateProfile>("affiliates.json"),
  ]);

  const user = users.find((u) => u.email === email);
  if (!user || !verifyPassword(input.password, user.passwordHash)) {
    rl?.fail();
    throw new Error("Invalid email or password.");
  }
  const affiliate = affiliates.find((a) => a.userId === user.id);
  if (!affiliate) {
    rl?.fail();
    throw new Error("Affiliate profile not found for this user.");
  }
  rl?.clear();

  const iat = Date.now();
  const exp = iat + TOKEN_TTL_MS;
  const token = await signToken({ uid: user.id, aid: affiliate.id, code: affiliate.code, iat, exp });

  return { token, expiresAt: exp, user: publicUserOf(user), affiliate };
}

export async function updateProfile(token: string, input: { name: string; phone?: string }) {
  const { user } = await verifyAffiliateToken(token);
  return queued(async () => {
    const users = await readJsonArray<AffiliateUserRecord>("users.json");
    const idx = users.findIndex((u) => u.id === user.id);
    if (idx === -1) throw new Error("Account not found.");
    const current = users[idx]!;
    const updated: AffiliateUserRecord = {
      ...current,
      name: input.name.trim(),
      phone: (input.phone ?? "").trim(),
    };
    users[idx] = updated;
    await writeJsonFile("users.json", users);
    return publicUserOf(updated);
  });
}

// ---------- tracking & orders ----------

export async function recordClick(input: { ref: string; productId?: string | undefined; path: string }) {
  const code = input.ref.trim().toUpperCase();
  if (!/^AFF\d+$/.test(code)) return { recorded: false };

  return queued(async () => {
    const affiliates = await readJsonArray<AffiliateProfile>("affiliates.json");
    const affiliate = affiliates.find((a) => a.code === code);
    if (!affiliate) return { recorded: false };

    const clicks = await readJsonArray<AffiliateClick>("clicks.json");
    const click: AffiliateClick = {
      id: `CLK-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
      affiliateId: affiliate.id,
      affiliateCode: affiliate.code,
      ...(input.productId && PRODUCTS.some((p) => p.id === input.productId) ? { productId: input.productId } : {}),
      path: input.path.slice(0, 200),
      createdAt: new Date().toISOString(),
    };
    clicks.push(click);
    await writeJsonFile("clicks.json", clicks);
    return { recorded: true };
  });
}

function commissionForStatus(
  orderTotal: number,
  status: OrderStatus,
  rate: number,
  current?: CommissionStatus,
): { amount: number; status: CommissionStatus } {
  if (status === "cancelled" || status === "refunded") {
    return { amount: 0, status: "void" };
  }
  const amount = Math.round(orderTotal * rate);
  if (status === "pending") {
    return { amount, status: "pending" };
  }
  return { amount, status: current === "paid" ? "paid" : "approved" };
}

export async function createReferredOrder(input: {
  ref: string;
  items: { productId: string; qty: number }[];
  customerName: string;
  customerAddress?: string;
  source: "cart" | "whatsapp" | "direct";
  initialStatus?: OrderStatus;
}) {
  const code = input.ref.trim().toUpperCase();
  if (!/^AFF\d+$/.test(code)) throw new Error("Invalid referral code.");

  return queued(async () => {
    const [affiliates, orders, commissions, overrides] = await Promise.all([
      readJsonArray<AffiliateProfile>("affiliates.json"),
      readJsonArray<AffiliateOrder>("orders.json"),
      readJsonArray<AffiliateCommission>("commissions.json"),
      readPriceOverrides(),
    ]);
    const affiliate = affiliates.find((a) => a.code === code);
    if (!affiliate) throw new Error("Affiliate code not found.");

    const orderItems: AffiliateOrderItem[] = [];
    for (const line of input.items) {
      const base = PRODUCTS.find((p) => p.id === line.productId);
      if (!base) throw new Error(`Unknown product: ${line.productId}`);
      const resolved = applyPriceOverride(base, overrides);
      const qty = Math.min(99, Math.max(1, Math.floor(line.qty)));
      const unitPrice = discountedPrice(resolved);
      orderItems.push({
        productId: resolved.id,
        productName: resolved.name,
        weight: resolved.weight,
        qty,
        unitPrice,
        lineTotal: unitPrice * qty,
      });
    }
    if (!orderItems.length) throw new Error("Order must contain at least one item.");

    const orderTotal = orderItems.reduce((sum, item) => sum + item.lineTotal, 0);
    const status: OrderStatus = input.initialStatus ?? "pending";
    const completedSalesCount = orders.filter((o) => o.affiliateId === affiliate.id && o.status === "completed").length;
    const rate = rateForSaleNumber(completedSalesCount + 1);
    const now = new Date().toISOString();
    const orderId = `ORD-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;

    const order: AffiliateOrder = {
      id: orderId,
      affiliateId: affiliate.id,
      affiliateCode: affiliate.code,
      userId: affiliate.userId,
      items: orderItems,
      orderTotal,
      commissionRate: rate,
      status,
      customerName: input.customerName.trim().slice(0, 80) || "Customer",
      customerAddress: (input.customerAddress ?? "").trim().slice(0, 300),
      source: input.source,
      createdAt: now,
      updatedAt: now,
    };

    const comp = commissionForStatus(orderTotal, status, rate);
    const commission: AffiliateCommission = {
      id: `COM-${crypto.randomBytes(4).toString("hex").toUpperCase()}`,
      orderId,
      affiliateId: affiliate.id,
      affiliateCode: affiliate.code,
      userId: affiliate.userId,
      orderTotal,
      rate,
      amount: comp.amount,
      status: comp.status,
      createdAt: now,
      updatedAt: now,
    };

    orders.push(order);
    commissions.push(commission);
    await writeJsonFile("orders.json", orders);
    await writeJsonFile("commissions.json", commissions);
    await syncProductsJson();

    return { order, commission };
  });
}

// ---------- affiliate dashboard data ----------

export function computeAffiliateStats(
  clicks: AffiliateClick[],
  orders: AffiliateOrder[],
  commissions: AffiliateCommission[],
): AffiliateStats {
  const successfulSales = orders.filter((o) => o.status === "completed").length;
  const approved = commissions.filter((c) => c.status === "approved").reduce((s, c) => s + c.amount, 0);
  const paid = commissions.filter((c) => c.status === "paid").reduce((s, c) => s + c.amount, 0);
  const awaiting = commissions.filter((c) => c.status === "pending").reduce((s, c) => s + c.amount, 0);
  return {
    totalClicks: clicks.length,
    totalOrders: orders.length,
    successfulSales,
    totalCommissionEarned: approved + paid,
    pendingCommission: approved,
    paidCommission: paid,
    awaitingConfirmationCommission: awaiting,
  };
}

export async function getDashboardData(token: string) {
  const { payload, user, affiliate } = await verifyAffiliateToken(token);
  const [clicksAll, ordersAll, commissionsAll, products] = await Promise.all([
    readJsonArray<AffiliateClick>("clicks.json"),
    readJsonArray<AffiliateOrder>("orders.json"),
    readJsonArray<AffiliateCommission>("commissions.json"),
    loadVisibleProducts(),
  ]);

  const clicks = clicksAll.filter((c) => c.affiliateId === affiliate.id);
  const orders = ordersAll
    .filter((o) => o.affiliateId === affiliate.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const commissions = commissionsAll
    .filter((c) => c.affiliateId === affiliate.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const stats = computeAffiliateStats(clicks, orders, commissions);

  return {
    expiresAt: payload.exp,
    user,
    affiliate,
    stats,
    products,
    orders,
    commissions,
    recentClicks: clicks.slice(-20).reverse(),
  };
}

// ---------- admin operations ----------

export async function adminGetAffiliateOverview() {
  const [users, affiliates, orders, commissions, clicks] = await Promise.all([
    readJsonArray<AffiliateUserRecord>("users.json"),
    readJsonArray<AffiliateProfile>("affiliates.json"),
    readJsonArray<AffiliateOrder>("orders.json"),
    readJsonArray<AffiliateCommission>("commissions.json"),
    readJsonArray<AffiliateClick>("clicks.json"),
  ]);

  const summaries = affiliates
    .map((aff) => {
      const u = users.find((x) => x.id === aff.userId);
      const aClicks = clicks.filter((c) => c.affiliateId === aff.id);
      const aOrders = orders.filter((o) => o.affiliateId === aff.id);
      const aComms = commissions.filter((c) => c.affiliateId === aff.id);
      return {
        affiliate: aff,
        user: u ? publicUserOf(u) : null,
        stats: computeAffiliateStats(aClicks, aOrders, aComms),
      };
    })
    .sort((a, b) => b.affiliate.createdAt.localeCompare(a.affiliate.createdAt));

  return {
    affiliates: summaries,
    orders: [...orders].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    commissions: [...commissions].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  };
}

export async function updateOrderStatus(orderId: string, status: OrderStatus) {
  return queued(async () => {
    const [orders, commissions] = await Promise.all([
      readJsonArray<AffiliateOrder>("orders.json"),
      readJsonArray<AffiliateCommission>("commissions.json"),
    ]);
    const oIdx = orders.findIndex((o) => o.id === orderId);
    if (oIdx === -1) throw new Error("Order not found.");
    const existing = orders[oIdx]!;
    const now = new Date().toISOString();
    const otherCompleted = orders.filter(
      (o) => o.id !== orderId && o.affiliateId === existing.affiliateId && o.status === "completed",
    ).length;
    const rate =
      (status === "completed" && existing.status !== "completed") ||
      (status === "pending" && existing.status !== "pending")
        ? rateForSaleNumber(otherCompleted + 1)
        : existing.commissionRate;
    const order = { ...existing, commissionRate: rate, status, updatedAt: now };
    orders[oIdx] = order;

    const cIdx = commissions.findIndex((c) => c.orderId === orderId);
    if (cIdx !== -1) {
      const { paidAt, ...rest } = commissions[cIdx]!;
      const next = commissionForStatus(order.orderTotal, status, rate, rest.status);
      commissions[cIdx] = {
        ...rest,
        rate,
        amount: next.amount,
        status: next.status,
        updatedAt: now,
        ...(next.status === "paid" && paidAt ? { paidAt } : {}),
      };
    }

    await writeJsonFile("orders.json", orders);
    await writeJsonFile("commissions.json", commissions);
    return { order, commission: cIdx !== -1 ? commissions[cIdx] : null };
  });
}

export async function markCommissionPaid(commissionId: string, paid: boolean) {
  return queued(async () => {
    const commissions = await readJsonArray<AffiliateCommission>("commissions.json");
    const cIdx = commissions.findIndex((c) => c.id === commissionId);
    if (cIdx === -1) throw new Error("Commission record not found.");
    const { paidAt: _, ...rest } = commissions[cIdx]!;
    if (rest.status === "void" || rest.status === "pending") {
      throw new Error("Only approved commissions from completed orders can be marked as paid.");
    }
    const now = new Date().toISOString();
    const updated: AffiliateCommission = {
      ...rest,
      status: paid ? "paid" : "approved",
      updatedAt: now,
      ...(paid ? { paidAt: now } : {}),
    };
    commissions[cIdx] = updated;
    await writeJsonFile("commissions.json", commissions);
    return updated;
  });
}

export async function adminUpdateAffiliateEmail(userId: string, email: string) {
  const nextEmail = email.trim().toLowerCase();
  return queued(async () => {
    const users = await readJsonArray<AffiliateUserRecord>("users.json");
    const idx = users.findIndex((u) => u.id === userId);
    if (idx === -1) throw new Error("Affiliate user not found.");
    if (users.some((u) => u.id !== userId && u.email === nextEmail)) {
      throw new Error("An account with this email already exists.");
    }
    const updated: AffiliateUserRecord = { ...users[idx]!, email: nextEmail };
    users[idx] = updated;
    await writeJsonFile("users.json", users);
    return publicUserOf(updated);
  });
}
