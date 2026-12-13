import { useEffect } from "react";

const REFERRAL_KEY = "hdg_affiliate_ref_v1";
const CLICK_SESSION_KEY = "hdg_affiliate_clicked_v1";
const REFERRAL_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 days attribution window

export type StoredReferral = {
  ref: string;
  productId?: string;
  capturedAt: number;
  expiresAt: number;
};

export function normalizeAffiliateCode(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const code = raw.trim().toUpperCase();
  return /^AFF\d+$/.test(code) ? code : null;
}

export function getActiveReferral(): StoredReferral | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(REFERRAL_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredReferral>;
    const ref = normalizeAffiliateCode(parsed.ref);
    if (!ref || !parsed.expiresAt || parsed.expiresAt <= Date.now()) {
      window.localStorage.removeItem(REFERRAL_KEY);
      return null;
    }
    return {
      ref,
      ...(typeof parsed.productId === "string" && parsed.productId ? { productId: parsed.productId } : {}),
      capturedAt: Number(parsed.capturedAt) || Date.now(),
      expiresAt: parsed.expiresAt,
    };
  } catch {
    return null;
  }
}

function saveReferral(ref: string, productId?: string) {
  if (typeof window === "undefined") return;
  try {
    const now = Date.now();
    const payload: StoredReferral = {
      ref,
      ...(productId ? { productId } : {}),
      capturedAt: now,
      expiresAt: now + REFERRAL_TTL_MS,
    };
    window.localStorage.setItem(REFERRAL_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage failures.
  }
}

function sendKeepaliveTrack(payload: Record<string, unknown>) {
  if (typeof window === "undefined") return;
  const body = JSON.stringify(payload);
  try {
    if (typeof navigator !== "undefined" && typeof navigator.sendBeacon === "function") {
      const blob = new Blob([body], { type: "application/json" });
      if (navigator.sendBeacon("/api/affiliate-track", blob)) return;
    }
    void fetch("/api/affiliate-track", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    // Non-blocking: tracking never interrupts browsing or WhatsApp checkout.
  }
}

/** Captures ?ref=AFF... (and optional &product=...) on page load and records a click once per session. */
export function useAffiliateReferralTracker() {
  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const ref = normalizeAffiliateCode(params.get("ref"));
    if (!ref) return;

    const productId = params.get("product")?.trim() || undefined;
    saveReferral(ref, productId);

    const path = `${window.location.pathname}${window.location.search}`;
    const dedupeKey = `${ref}:${productId ?? ""}:${window.location.pathname}`;
    try {
      const seen = window.sessionStorage.getItem(CLICK_SESSION_KEY);
      if (seen === dedupeKey) return;
      window.sessionStorage.setItem(CLICK_SESSION_KEY, dedupeKey);
    } catch {
      // Ignore sessionStorage errors and still record once.
    }

    sendKeepaliveTrack({ kind: "click", ref, productId, path });
  }, []);
}

export function appendReferralToMessage(message: string): string {
  const active = getActiveReferral();
  if (!active) return message;
  return `${message}\n\nReferral Code: ${active.ref}`;
}

export function submitAffiliateOrderIfReferred(input: {
  items: { productId: string; qty: number }[];
  customerName?: string;
  customerAddress?: string;
  source: "cart" | "whatsapp";
}) {
  const active = getActiveReferral();
  if (!active || !input.items.length) return;
  sendKeepaliveTrack({
    kind: "order",
    ref: active.ref,
    items: input.items,
    customerName: input.customerName?.trim() || "WhatsApp Customer",
    customerAddress: input.customerAddress?.trim() || "",
    source: input.source,
  });
}
