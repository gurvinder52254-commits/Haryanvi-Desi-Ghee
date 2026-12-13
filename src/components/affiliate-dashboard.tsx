import { useState, type FormEvent } from "react";
import { discountedPrice, rupees, type Product } from "@/config/site";
import {
  AFFILIATE_TIERS,
  buildAffiliateHomeLink,
  buildAffiliateProductLink,
  tierForSales,
  updateAffiliateProfile,
  type AffiliateDashboardData,
  type AffiliateOrder,
  type AffiliateCommission,
} from "@/lib/affiliate";
import { productImage } from "@/lib/product-media";

export type DashboardTab = "dashboard" | "links" | "products" | "orders" | "commissions" | "profile";

export const DASHBOARD_TABS: { id: DashboardTab; label: string }[] = [
  { id: "dashboard", label: "Affiliate Dashboard" },
  { id: "links", label: "My Affiliate Links" },
  { id: "products", label: "Products" },
  { id: "orders", label: "My Orders" },
  { id: "commissions", label: "Commission History" },
  { id: "profile", label: "Profile / Logout" },
];

function fmtDate(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? ""
    : d.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

function CopyShareRow({ label, url }: { label: string; url: string }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked: input stays selectable.
    }
  }

  const shareHref = `https://wa.me/?text=${encodeURIComponent(`Check out pure Haryanvi Swad products: ${url}`)}`;

  return (
    <div className="rounded-2xl border border-border bg-background p-4">
      <p className="text-xs font-semibold uppercase tracking-wider text-earth">{label}</p>
      <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center">
        <input
          type="text"
          readOnly
          value={url}
          aria-label={label}
          onFocus={(e) => e.currentTarget.select()}
          className="min-w-0 flex-1 rounded-xl border border-border bg-card px-3.5 py-2.5 font-mono text-xs text-foreground sm:text-sm"
        />
        <div className="flex shrink-0 gap-2">
          <button
            type="button"
            onClick={copy}
            className="rounded-full bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground transition hover:brightness-110 sm:text-sm"
          >
            {copied ? "Copied!" : "Copy Link"}
          </button>
          <a
            href={shareHref}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-full bg-whatsapp px-4 py-2 text-xs font-semibold text-whatsapp-foreground transition hover:brightness-110 sm:text-sm"
          >
            Share
          </a>
        </div>
      </div>
    </div>
  );
}

const ORDER_BADGE: Record<AffiliateOrder["status"], string> = {
  pending: "bg-gold/20 text-earth",
  completed: "bg-whatsapp/15 text-whatsapp",
  cancelled: "bg-destructive/10 text-destructive",
  refunded: "bg-destructive/10 text-destructive",
};

const COMM_BADGE: Record<AffiliateCommission["status"], string> = {
  pending: "bg-gold/20 text-earth",
  approved: "bg-primary/10 text-primary",
  paid: "bg-whatsapp/15 text-whatsapp",
  void: "bg-destructive/10 text-destructive",
};

const COMM_LABEL: Record<AffiliateCommission["status"], string> = {
  pending: "Awaiting Order Confirmation",
  approved: "Approved (Pending Payout)",
  paid: "Paid",
  void: "Cancelled / Refunded (₹0)",
};

export function OverviewPanel({
  data,
  onNavigate,
}: {
  data: AffiliateDashboardData;
  onNavigate: (tab: DashboardTab) => void;
}) {
  const { user, affiliate, stats, orders } = data;
  const mainLink = buildAffiliateHomeLink(affiliate.code);
  const tier = tierForSales(stats.successfulSales);
  const nextPct = Math.round(tier.nextSaleRate * 100);

  const cards = [
    { label: "Total Clicks", value: String(stats.totalClicks), hint: "Referral link visits" },
    { label: "Total Orders", value: String(stats.totalOrders), hint: "All referred orders" },
    { label: "Successful Sales", value: String(stats.successfulSales), hint: `${tier.current.badge} ${tier.current.name} Tier` },
    { label: "Total Commission Earned", value: rupees(stats.totalCommissionEarned), hint: "10%–20% tiered commission" },
    {
      label: "Pending Commission",
      value: rupees(stats.pendingCommission),
      hint:
        stats.awaitingConfirmationCommission > 0
          ? `+ ${rupees(stats.awaitingConfirmationCommission)} awaiting order confirmation`
          : "Approved, awaiting payout",
    },
    { label: "Paid Commission", value: rupees(stats.paidCommission), hint: "Transferred payouts" },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-gold/40 bg-card p-6 shadow-warm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.25em] text-earth">Welcome back</p>
            <h2 className="mt-1 font-display text-3xl font-bold text-primary">{user.name}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              <span>Unique Affiliate ID:</span>
              <span className="rounded-full bg-primary px-3 py-0.5 font-mono text-xs font-bold text-primary-foreground">
                {affiliate.code}
              </span>
              <span className="rounded-full bg-gold/25 px-3 py-0.5 text-xs font-semibold text-primary">
                {tier.current.badge} {tier.current.name} · Next sale: {nextPct}%
              </span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate("products")}
            className="rounded-full bg-gradient-gold px-5 py-2.5 text-sm font-semibold text-accent-foreground shadow-warm transition hover:scale-105"
          >
            Promote Products (Up to 20%)
          </button>
        </div>

        <div className="mt-5">
          <CopyShareRow label="Your Unique Affiliate Link" url={mainLink} />
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 shadow-warm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-xl font-bold text-primary">Commission Levels (Earn up to 20%)</h3>
            <p className="text-xs text-muted-foreground">
              {tier.next
                ? `${tier.salesToNext} more completed sale${tier.salesToNext === 1 ? "" : "s"} to unlock ${tier.next.badge} ${tier.next.name} (${tier.next.percent}% Commission)`
                : "🥇 Top Gold tier unlocked! You earn 20% commission on every successful order."}
            </p>
          </div>
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {AFFILIATE_TIERS.map((t) => {
            const active = tier.current.id === t.id;
            return (
              <div
                key={t.id}
                className={`rounded-xl border p-3.5 transition ${
                  active ? "border-gold bg-primary text-primary-foreground shadow-warm" : "border-border bg-secondary/40 text-primary"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">
                    {t.badge} {t.name}
                  </span>
                  <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${active ? "bg-gold text-primary" : "bg-card text-earth"}`}>
                    {t.percent}%
                  </span>
                </div>
                <p className={`mt-1 text-xs ${active ? "opacity-90" : "text-muted-foreground"}`}>{t.salesLabel}</p>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {cards.map((c) => (
          <div key={c.label} className="rounded-2xl border border-border bg-card p-5 shadow-warm">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{c.label}</p>
            <p className="mt-2 font-display text-3xl font-bold text-primary">{c.value}</p>
            <p className="mt-1 text-xs text-muted-foreground">{c.hint}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-warm">
        <div className="flex items-center justify-between gap-3">
          <h3 className="font-display text-2xl font-bold text-primary">Recent Referred Orders</h3>
          <button type="button" onClick={() => onNavigate("orders")} className="text-sm font-semibold text-earth hover:underline">
            View all →
          </button>
        </div>
        {orders.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">
            No orders yet. Share your affiliate link or a product link to earn 10%–20% commission on every successful order!
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-3">Order</th>
                  <th className="py-2 pr-3">Items</th>
                  <th className="py-2 pr-3">Amount</th>
                  <th className="py-2 pr-3">Commission</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {orders.slice(0, 5).map((o) => {
                  const comm = o.status === "cancelled" || o.status === "refunded" ? 0 : Math.round(o.orderTotal * o.commissionRate);
                  const pct = Math.round(o.commissionRate * 100);
                  return (
                    <tr key={o.id} className="border-b border-border/60 last:border-0">
                      <td className="py-3 pr-3 font-mono text-xs font-semibold text-primary">{o.id}</td>
                      <td className="py-3 pr-3 text-foreground">
                        {o.items.map((it) => `${it.productName} ${it.weight} ×${it.qty}`).join(", ")}
                      </td>
                      <td className="py-3 pr-3 font-semibold">{rupees(o.orderTotal)}</td>
                      <td className="py-3 pr-3 font-semibold text-earth">
                        {rupees(comm)} <span className="text-xs font-normal text-muted-foreground">({pct}%)</span>
                      </td>
                      <td className="py-3">
                        <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${ORDER_BADGE[o.status]}`}>
                          {o.status}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function LinksPanel({ data }: { data: AffiliateDashboardData }) {
  const [selectedId, setSelectedId] = useState(data.products[0]?.id ?? "");
  const selected = data.products.find((p) => p.id === selectedId) ?? data.products[0];
  const mainLink = buildAffiliateHomeLink(data.affiliate.code);
  const productLink = selected ? buildAffiliateProductLink(data.affiliate.code, selected) : mainLink;
  const { nextSaleRate } = tierForSales(data.stats.successfulSales);
  const activePct = Math.round(nextSaleRate * 100);

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-warm">
        <h2 className="font-display text-2xl font-bold text-primary">My Affiliate Links</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Share your store link or generate a custom link for any Haryanvi Swad product. Every link carries your Affiliate ID{" "}
          <span className="font-mono font-semibold text-primary">{data.affiliate.code}</span>.
        </p>
        <div className="mt-5 space-y-4">
          <CopyShareRow label="Main Store Affiliate Link" url={mainLink} />
          <div className="rounded-2xl border border-border bg-secondary/50 p-4">
            {data.products.length === 0 ? (
              <p className="text-sm text-muted-foreground">No active products available right now.</p>
            ) : (
              <>
                <label className="block text-sm font-semibold text-primary">
                  Generate Product-Specific Link
                  <select
                    value={selected?.id ?? ""}
                    onChange={(e) => setSelectedId(e.target.value)}
                    className="mt-1.5 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm text-foreground"
                  >
                    {data.products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.weight}) – {rupees(discountedPrice(p))}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="mt-3">
                  <CopyShareRow
                    label={selected ? `${selected.name} (${selected.weight}) · Earn ${rupees(Math.round(discountedPrice(selected) * nextSaleRate))}/order (${activePct}%)` : "Product Link"}
                    url={productLink}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-warm">
        <h3 className="font-display text-xl font-bold text-primary">Recent Link Clicks ({data.stats.totalClicks})</h3>
        {data.recentClicks.length === 0 ? (
          <p className="mt-3 text-sm text-muted-foreground">No clicks recorded yet.</p>
        ) : (
          <ul className="mt-4 divide-y divide-border text-sm">
            {data.recentClicks.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span className="font-mono text-xs text-foreground">{c.path}</span>
                <span className="text-xs text-muted-foreground">
                  {c.productId ? `Product: ${c.productId} · ` : ""}
                  {fmtDate(c.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export function ProductsPanel({ data }: { data: AffiliateDashboardData }) {
  const [generated, setGenerated] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const { nextSaleRate } = tierForSales(data.stats.successfulSales);
  const activePct = Math.round(nextSaleRate * 100);

  async function generateAndCopy(p: Product) {
    const link = buildAffiliateProductLink(data.affiliate.code, p);
    setGenerated((prev) => ({ ...prev, [p.id]: link }));
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(p.id);
      setTimeout(() => setCopiedId((cur) => (cur === p.id ? null : cur)), 2000);
    } catch {
      // Link still shown in card for manual copy.
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-warm">
        <h2 className="font-display text-2xl font-bold text-primary">Promote Haryanvi Swad Products</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Earn <b>up to 20% commission</b> (🥉 1–10 Sales: 10% · 🥈 11–20 Sales: 15% · 🥇 21+ Sales: 20%). Your active rate is{" "}
          <b>{activePct}%</b>. Click <b>Generate Affiliate Link</b> on any product below.
        </p>
      </div>

      {data.products.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-8 text-center text-sm text-muted-foreground shadow-warm">
          All product categories are currently paused by admin. Please check back soon.
        </div>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {data.products.map((p) => {
            const price = discountedPrice(p);
            const commission = Math.round(price * nextSaleRate);
            const link = generated[p.id];
            return (
              <div key={p.id} className="flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-warm">
                <div className="flex items-center gap-4 p-4">
                  <img
                    src={productImage(p.type, p.id)}
                    alt={`${p.name} ${p.weight}`}
                    className={`h-20 w-20 shrink-0 rounded-xl ${p.type === "atta" ? "bg-white object-contain p-1" : "bg-secondary object-cover"}`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="font-bold text-primary">{p.name}</p>
                    <p className="text-xs text-muted-foreground">{p.weight}</p>
                    <p className="mt-1 font-display text-xl font-bold text-earth">
                      {rupees(price)} {price < p.mrp && <s className="text-xs font-normal text-muted-foreground">{rupees(p.mrp)}</s>}
                    </p>
                    <p className="text-xs font-semibold text-whatsapp">
                      Your {activePct}% Commission: {rupees(commission)}
                    </p>
                  </div>
                </div>
                <div className="mt-auto border-t border-border bg-secondary/40 p-4">
                  <button
                    type="button"
                    onClick={() => void generateAndCopy(p)}
                    className="w-full rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground transition hover:brightness-110"
                  >
                    {copiedId === p.id ? "Link Generated & Copied!" : "Generate Affiliate Link"}
                  </button>
                  {link && (
                    <input
                      type="text"
                      readOnly
                      value={link}
                      aria-label={`${p.name} ${p.weight} affiliate link`}
                      onFocus={(e) => e.currentTarget.select()}
                      className="mt-2 w-full rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-[11px] text-foreground"
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function OrdersPanel({ orders }: { orders: AffiliateOrder[] }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-6 shadow-warm">
      <h2 className="font-display text-2xl font-bold text-primary">My Referred Orders</h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Orders placed through your affiliate links. Cancelled and refunded orders earn ₹0 commission.
      </p>
      {orders.length === 0 ? (
        <p className="mt-6 rounded-xl bg-secondary p-6 text-center text-sm text-muted-foreground">No orders found yet.</p>
      ) : (
        <div className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[40rem] text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase text-muted-foreground">
                <th className="py-2 pr-3">Order ID</th>
                <th className="py-2 pr-3">Date</th>
                <th className="py-2 pr-3">Customer</th>
                <th className="py-2 pr-3">Products</th>
                <th className="py-2 pr-3">Order Total</th>
                <th className="py-2 pr-3">Commission</th>
                <th className="py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const comm = o.status === "cancelled" || o.status === "refunded" ? 0 : Math.round(o.orderTotal * o.commissionRate);
                const pct = Math.round(o.commissionRate * 100);
                return (
                  <tr key={o.id} className="border-b border-border/60 align-top last:border-0">
                    <td className="py-3 pr-3 font-mono text-xs font-semibold text-primary">{o.id}</td>
                    <td className="py-3 pr-3 text-muted-foreground">{fmtDate(o.createdAt)}</td>
                    <td className="py-3 pr-3">{o.customerName}</td>
                    <td className="py-3 pr-3">
                      {o.items.map((it) => `${it.productName} (${it.weight}) ×${it.qty}`).join(", ")}
                    </td>
                    <td className="py-3 pr-3 font-semibold">{rupees(o.orderTotal)}</td>
                    <td className="py-3 pr-3 font-semibold text-earth">
                      {rupees(comm)} <span className="text-xs font-normal text-muted-foreground">({pct}%)</span>
                    </td>
                    <td className="py-3">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${ORDER_BADGE[o.status]}`}>
                        {o.status}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function CommissionsPanel({ commissions, stats }: { commissions: AffiliateCommission[]; stats: AffiliateDashboardData["stats"] }) {
  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-border bg-card p-5 shadow-warm">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Total Earned</p>
          <p className="mt-1 font-display text-3xl font-bold text-primary">{rupees(stats.totalCommissionEarned)}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-warm">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Pending Payout</p>
          <p className="mt-1 font-display text-3xl font-bold text-earth">{rupees(stats.pendingCommission)}</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5 shadow-warm">
          <p className="text-xs font-semibold uppercase text-muted-foreground">Paid Out</p>
          <p className="mt-1 font-display text-3xl font-bold text-whatsapp">{rupees(stats.paidCommission)}</p>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-6 shadow-warm">
        <h2 className="font-display text-2xl font-bold text-primary">Commission History</h2>
        {commissions.length === 0 ? (
          <p className="mt-4 text-sm text-muted-foreground">No commission records yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[36rem] text-left text-sm">
              <thead>
                <tr className="border-b border-border text-xs uppercase text-muted-foreground">
                  <th className="py-2 pr-3">Order ID</th>
                  <th className="py-2 pr-3">Date</th>
                  <th className="py-2 pr-3">Order Total</th>
                  <th className="py-2 pr-3">Rate</th>
                  <th className="py-2 pr-3">Commission</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody>
                {commissions.map((c) => (
                  <tr key={c.id} className="border-b border-border/60 last:border-0">
                    <td className="py-3 pr-3 font-mono text-xs font-semibold text-primary">{c.orderId}</td>
                    <td className="py-3 pr-3 text-muted-foreground">{fmtDate(c.createdAt)}</td>
                    <td className="py-3 pr-3">{rupees(c.orderTotal)}</td>
                    <td className="py-3 pr-3">{Math.round(c.rate * 100)}%</td>
                    <td className="py-3 pr-3 font-bold text-earth">{rupees(c.amount)}</td>
                    <td className="py-3">
                      <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${COMM_BADGE[c.status]}`}>
                        {COMM_LABEL[c.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

export function ProfilePanel({
  data,
  token,
  onProfileSaved,
  onLogout,
  onAuthExpired,
}: {
  data: AffiliateDashboardData;
  token: string;
  onProfileSaved: (name: string, phone: string) => void;
  onLogout: () => void;
  onAuthExpired: () => void;
}) {
  const [name, setName] = useState(data.user.name);
  const [phone, setPhone] = useState(data.user.phone);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const updated = await updateAffiliateProfile({ data: { token, name, phone } });
      onProfileSaved(updated.name, updated.phone);
      setMessage("Profile updated.");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not update profile.";
      if (/expired|invalid|token|account/i.test(msg)) {
        onAuthExpired();
        return;
      }
      setError(msg);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-6 md:grid-cols-2">
      <div className="rounded-2xl border border-border bg-card p-6 shadow-warm">
        <h2 className="font-display text-2xl font-bold text-primary">Affiliate Profile</h2>
        <dl className="mt-4 grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 text-sm">
          <dt className="text-muted-foreground">User ID</dt>
          <dd className="font-mono font-semibold text-primary">{data.user.id}</dd>
          <dt className="text-muted-foreground">Affiliate ID</dt>
          <dd className="font-mono font-semibold text-earth">{data.affiliate.code}</dd>
          <dt className="text-muted-foreground">Email</dt>
          <dd className="font-semibold">{data.user.email}</dd>
          <dt className="text-muted-foreground">Session Expires</dt>
          <dd className="text-muted-foreground">{fmtDate(new Date(data.expiresAt).toISOString())} (30-day token)</dd>
        </dl>

        <form onSubmit={save} className="mt-6 space-y-4">
          <label className="block text-sm font-semibold text-primary">
            Name
            <input
              type="text"
              required
              minLength={2}
              maxLength={80}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm"
            />
          </label>
          <label className="block text-sm font-semibold text-primary">
            WhatsApp / Phone
            <input
              type="tel"
              maxLength={20}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="mt-1 w-full rounded-xl border border-border bg-background px-4 py-2.5 text-sm"
            />
          </label>
          {message && <p className="text-sm font-semibold text-whatsapp">{message}</p>}
          {error && <p className="text-sm font-semibold text-destructive">{error}</p>}
          <button
            type="submit"
            disabled={saving}
            className="rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground transition hover:brightness-110 disabled:opacity-60"
          >
            {saving ? "Saving..." : "Save Profile"}
          </button>
        </form>
      </div>

      <div className="flex flex-col justify-between rounded-2xl border border-border bg-card p-6 shadow-warm">
        <div>
          <h3 className="font-display text-2xl font-bold text-primary">Account Session</h3>
          <p className="mt-2 text-sm text-muted-foreground">
            Your authentication token is stored in your browser with automatic 30-day expiry and verified on the server for every request.
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="mt-6 w-full rounded-full border-2 border-destructive px-6 py-3 font-semibold text-destructive transition hover:bg-destructive hover:text-white"
        >
          Logout
        </button>
      </div>
    </div>
  );
}
