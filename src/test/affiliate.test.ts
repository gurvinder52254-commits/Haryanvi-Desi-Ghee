import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PRODUCTS, discountedPrice } from "@/config/site";
import {
  buildAffiliateHomeLink,
  buildAffiliateProductLink,
  clearAffiliateToken,
  getValidAffiliateToken,
  rateForSaleNumber,
  saveAffiliateToken,
  tierForSales,
} from "@/lib/affiliate";
import {
  OTP_TTL_MS,
  TOKEN_TTL_MS,
  adminCreateAffiliate,
  adminGetAffiliateOverview,
  adminUpdateAffiliateEmail,
  createReferredOrder,
  getDashboardData,
  loginAffiliate,
  markCommissionPaid,
  recordClick,
  registerAffiliate,
  requestSignupOtp,
  updateOrderStatus,
  verifyAffiliateToken,
} from "@/lib/affiliate.server";
import { saveCategoryVisibility } from "@/lib/product-prices.server";

describe("Affiliate marketing system", () => {
  let tmpDir = "";

  afterEach(async () => {
    vi.useRealTimers();
    delete process.env["AFFILIATE_DATA_DIR"];
    delete process.env["AFFILIATE_SESSION_SECRET"];
    delete process.env["PRODUCT_PRICES_FILE"];
    delete process.env["CATEGORY_VISIBILITY_FILE"];
    window.localStorage.clear();
    if (tmpDir) {
      await fs.rm(tmpDir, { recursive: true, force: true });
      tmpDir = "";
    }
  });

  async function setupTmp() {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), "hdg-affiliate-"));
    process.env["AFFILIATE_DATA_DIR"] = tmpDir;
    process.env["AFFILIATE_SESSION_SECRET"] = "test-affiliate-secret-key-at-least-32-chars";
    process.env["PRODUCT_PRICES_FILE"] = path.join(tmpDir, "product-prices.json");
    process.env["CATEGORY_VISIBILITY_FILE"] = path.join(tmpDir, "category-visibility.json");
  }

  async function registerWithOtp(input: { name: string; email: string; phone?: string; password: string }) {
    const res = await requestSignupOtp({ email: input.email, skipCooldown: true });
    if (res.sentByServer) throw new Error("Expected local OTP in test");
    return registerAffiliate({ ...input, otp: res.otpCode });
  }

  it("requires valid email OTP and registers multiple users with hashed passwords and JSON persistence", async () => {
    await setupTmp();

    await expect(
      registerAffiliate({ name: "No Otp", email: "nootp@example.com", password: "password123", otp: "123456" }),
    ).rejects.toThrow(/OTP/i);

    const otpRes = await requestSignupOtp({ email: "asha@example.com", skipCooldown: true });
    expect(otpRes.sentByServer).toBe(false);
    if (otpRes.sentByServer) throw new Error("unexpected");
    expect(otpRes.otpCode).toMatch(/^\d{6}$/);

    const wrongOtp = otpRes.otpCode === "000000" ? "111111" : "000000";
    await expect(
      registerAffiliate({
        name: "Asha Sharma",
        email: "asha@example.com",
        phone: "9876543210",
        password: "password123",
        otp: wrongOtp,
      }),
    ).rejects.toThrow(/Galat OTP/i);

    const a1 = await registerAffiliate({
      name: "Asha Sharma",
      email: "asha@example.com",
      phone: "9876543210",
      password: "password123",
      otp: otpRes.otpCode,
    });
    const a2 = await registerWithOtp({
      name: "Ravi Verma",
      email: "ravi@example.com",
      password: "secretpassword",
    });

    expect(a1.user.id).not.toBe(a2.user.id);
    expect(a1.affiliate.code).toBe("AFF1025");
    expect(a2.affiliate.code).toBe("AFF1026");
    expect(a1.expiresAt - Date.now()).toBeGreaterThan(29 * 24 * 60 * 60 * 1000);

    await expect(requestSignupOtp({ email: "ASHA@example.com", skipCooldown: true })).rejects.toThrow(/already exists/i);

    await expect(loginAffiliate({ email: "asha@example.com", password: "wrong" })).rejects.toThrow(/Invalid/i);
    const logged = await loginAffiliate({ email: "asha@example.com", password: "password123" });
    expect(logged.affiliate.code).toBe("AFF1025");

    const usersRaw = await fs.readFile(path.join(tmpDir, "users.json"), "utf8");
    expect(usersRaw).not.toContain("password123");
    const productsRaw = await fs.readFile(path.join(tmpDir, "products.json"), "utf8");
    expect(JSON.parse(productsRaw).length).toBe(PRODUCTS.length);
  });

  it("rejects expired signup OTPs after 15 minutes", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T00:00:00Z"));
    await setupTmp();

    const otpRes = await requestSignupOtp({ email: "late@example.com", skipCooldown: true });
    if (otpRes.sentByServer) throw new Error("unexpected");

    vi.setSystemTime(Date.now() + OTP_TTL_MS + 1000);
    await expect(
      registerAffiliate({
        name: "Late User",
        email: "late@example.com",
        password: "password123",
        otp: otpRes.otpCode,
      }),
    ).rejects.toThrow(/expired/i);
  });

  it("generates unique store and product links, tracks clicks, and calculates tiered commissions", async () => {
    await setupTmp();

    const a1 = await registerWithOtp({ name: "Creator One", email: "c1@example.com", password: "password123" });
    const a2 = await registerWithOtp({ name: "Creator Two", email: "c2@example.com", password: "password123" });

    const cow1kg = PRODUCTS.find((p) => p.id === "1kg")!;
    expect(buildAffiliateHomeLink(a1.affiliate.code)).toBe(`${window.location.origin}/?ref=AFF1025`);
    const prodLink = buildAffiliateProductLink(a1.affiliate.code, cow1kg);
    expect(prodLink).toContain("ref=AFF1025");
    expect(prodLink).toContain("product=1kg");

    await recordClick({ ref: "aff1025", productId: "1kg", path: "/products/cow-desi-ghee?ref=AFF1025&product=1kg" });
    await recordClick({ ref: "AFF1025", path: "/?ref=AFF1025" });

    const ord1 = await createReferredOrder({
      ref: "AFF1025",
      items: [{ productId: "1kg", qty: 2 }],
      customerName: "Mohan",
      source: "cart",
    });
    const expectedTotal1 = discountedPrice(cow1kg) * 2;
    expect(ord1.order.orderTotal).toBe(expectedTotal1);
    expect(ord1.order.status).toBe("pending");
    await updateOrderStatus(ord1.order.id, "completed");

    const ord2 = await createReferredOrder({
      ref: "AFF1025",
      items: [{ productId: "1kg", qty: 1 }],
      customerName: "Sohan",
      source: "whatsapp",
    });
    await updateOrderStatus(ord2.order.id, "completed");
    await markCommissionPaid(ord2.commission.id, true);

    const ord3 = await createReferredOrder({
      ref: "AFF1025",
      items: [{ productId: "1kg", qty: 1 }],
      customerName: "Rohan",
      source: "cart",
    });
    await updateOrderStatus(ord3.order.id, "cancelled");

    const ord4 = await createReferredOrder({
      ref: "AFF1025",
      items: [{ productId: "1kg", qty: 1 }],
      customerName: "Kiran",
      source: "cart",
    });
    await updateOrderStatus(ord4.order.id, "refunded");

    const dash1 = await getDashboardData(a1.token);
    const expectedComm1 = Math.round(expectedTotal1 * 0.1);
    const expectedComm2 = Math.round(discountedPrice(cow1kg) * 0.1);

    expect(dash1.stats.totalClicks).toBe(2);
    expect(dash1.stats.totalOrders).toBe(4);
    expect(dash1.stats.successfulSales).toBe(2);
    expect(dash1.stats.pendingCommission).toBe(expectedComm1);
    expect(dash1.stats.paidCommission).toBe(expectedComm2);
    expect(dash1.stats.totalCommissionEarned).toBe(expectedComm1 + expectedComm2);

    const overview = await adminGetAffiliateOverview();
    expect(overview.affiliates.length).toBe(2);
    expect(overview.orders.length).toBe(4);

    const dash2 = await getDashboardData(a2.token);
    expect(dash2.stats.totalClicks).toBe(0);
    expect(dash2.stats.totalOrders).toBe(0);
    expect(dash2.orders).toEqual([]);
    expect(dash2.commissions).toEqual([]);
  });

  it("handles empty (0-byte) JSON files gracefully without JSON parse errors", async () => {
    await setupTmp();
    await fs.writeFile(path.join(tmpDir, "users.json"), "", "utf8");
    await fs.writeFile(path.join(tmpDir, "clicks.json"), "   \n", "utf8");
    await fs.writeFile(path.join(tmpDir, "otps.json"), "", "utf8");

    const acc = await registerWithOtp({ name: "Clean Start", email: "clean@example.com", password: "password123" });
    expect(acc.affiliate.code).toBe("AFF1025");
    await recordClick({ ref: acc.affiliate.code, path: "/?ref=AFF1025" });
    const dash = await getDashboardData(acc.token);
    expect(dash.stats.totalClicks).toBe(1);
  });

  it("enforces 30-day token expiry on both server and client localStorage", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-01T00:00:00Z"));
    await setupTmp();

    const a1 = await registerWithOtp({ name: "Expiry Test", email: "exp@example.com", password: "password123" });
    saveAffiliateToken(a1.token, a1.expiresAt);
    expect(getValidAffiliateToken()).toBe(a1.token);
    await expect(verifyAffiliateToken(a1.token)).resolves.toMatchObject({ affiliate: { code: "AFF1025" } });

    vi.setSystemTime(Date.now() + TOKEN_TTL_MS + 1000);
    expect(getValidAffiliateToken()).toBeNull();
    await expect(verifyAffiliateToken(a1.token)).rejects.toThrow(/expired/i);

    clearAffiliateToken();
  });

  it("hides products from categories turned OFF in admin", async () => {
    await setupTmp();
    const acc = await registerWithOtp({ name: "Category Filter", email: "cat@example.com", password: "password123" });

    await saveCategoryVisibility("oil", false);
    await saveCategoryVisibility("atta", false);

    const dash = await getDashboardData(acc.token);
    expect(dash.products.some((p) => p.type === "oil" || p.type === "atta")).toBe(false);
    expect(dash.products.some((p) => p.type === "cow")).toBe(true);
    expect(dash.products.some((p) => p.type === "buffalo")).toBe(true);
  });

  it("applies Bronze (10%), Silver (15%), and Gold (20%) commission tiers by sales count", async () => {
    expect(rateForSaleNumber(1)).toBe(0.1);
    expect(rateForSaleNumber(10)).toBe(0.1);
    expect(rateForSaleNumber(11)).toBe(0.15);
    expect(rateForSaleNumber(20)).toBe(0.15);
    expect(rateForSaleNumber(21)).toBe(0.2);

    expect(tierForSales(0).current.id).toBe("bronze");
    expect(tierForSales(10).current.id).toBe("bronze");
    expect(tierForSales(10).nextSaleRate).toBe(0.15);
    expect(tierForSales(11).current.id).toBe("silver");
    expect(tierForSales(20).current.id).toBe("silver");
    expect(tierForSales(20).nextSaleRate).toBe(0.2);
    expect(tierForSales(21).current.id).toBe("gold");
    expect(tierForSales(21).next).toBeNull();

    await setupTmp();
    const acc = await registerWithOtp({ name: "Tier Tester", email: "tier@example.com", password: "password123" });
    const cow1kg = PRODUCTS.find((p) => p.id === "1kg")!;
    const unitTotal = discountedPrice(cow1kg);

    // 10 completed Bronze sales -> 10%
    for (let i = 1; i <= 10; i += 1) {
      const created = await createReferredOrder({
        ref: acc.affiliate.code,
        items: [{ productId: "1kg", qty: 1 }],
        customerName: `Buyer ${i}`,
        source: "cart",
      });
      expect(created.commission.rate).toBe(0.1);
      await updateOrderStatus(created.order.id, "completed");
    }

    // 11th..20th sales -> Silver 15%
    const sale11 = await createReferredOrder({
      ref: acc.affiliate.code,
      items: [{ productId: "1kg", qty: 1 }],
      customerName: "Buyer 11",
      source: "cart",
    });
    expect(sale11.commission.rate).toBe(0.15);
    expect(sale11.commission.amount).toBe(Math.round(unitTotal * 0.15));
    await updateOrderStatus(sale11.order.id, "completed");

    for (let i = 12; i <= 20; i += 1) {
      const created = await createReferredOrder({
        ref: acc.affiliate.code,
        items: [{ productId: "1kg", qty: 1 }],
        customerName: `Buyer ${i}`,
        source: "cart",
      });
      await updateOrderStatus(created.order.id, "completed");
    }

    // 21st sale -> Gold 20%
    const sale21 = await createReferredOrder({
      ref: acc.affiliate.code,
      items: [{ productId: "1kg", qty: 1 }],
      customerName: "Buyer 21",
      source: "cart",
    });
    expect(sale21.commission.rate).toBe(0.2);
    expect(sale21.commission.amount).toBe(Math.round(unitTotal * 0.2));
  });

  it("allows admin to create an affiliate account directly without email OTP", async () => {
    await setupTmp();

    const created = await adminCreateAffiliate({
      name: "Admin Added User",
      email: "AdminUser@example.com",
      phone: "+91 98765 00000",
      password: "secret123",
    });

    expect(created.user.email).toBe("adminuser@example.com");
    expect(created.affiliate.code).toBe("AFF1025");

    const logged = await loginAffiliate({ email: "adminuser@example.com", password: "secret123" });
    expect(logged.affiliate.code).toBe("AFF1025");

    await expect(
      adminCreateAffiliate({ name: "Duplicate", email: "adminuser@example.com", password: "secret123" }),
    ).rejects.toThrow(/already exists/i);

    const updated = await adminUpdateAffiliateEmail(created.user.id, "NewEmail@example.com");
    expect(updated.email).toBe("newemail@example.com");
    await expect(loginAffiliate({ email: "adminuser@example.com", password: "secret123" })).rejects.toThrow(/Invalid/i);
    const loggedNew = await loginAffiliate({ email: "newemail@example.com", password: "secret123" });
    expect(loggedNew.affiliate.code).toBe("AFF1025");
  });
});
