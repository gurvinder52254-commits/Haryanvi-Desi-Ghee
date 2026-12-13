import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { Footer, Header } from "@/components/site-layout";
import {
  CommissionsPanel,
  DASHBOARD_TABS,
  LinksPanel,
  OrdersPanel,
  OverviewPanel,
  ProductsPanel,
  ProfilePanel,
  type DashboardTab,
} from "@/components/affiliate-dashboard";
import {
  clearAffiliateToken,
  getAffiliateDashboard,
  getValidAffiliateToken,
  type AffiliateDashboardData,
} from "@/lib/affiliate";

export const Route = createFileRoute("/affiliate/")({
  head: () => ({
    meta: [
      { title: "Affiliate Dashboard – Haryanvi Swad" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AffiliateDashboardPage,
});

function AffiliateDashboardPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<DashboardTab>("dashboard");
  const [token, setToken] = useState<string | null>(null);
  const [data, setData] = useState<AffiliateDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const logoutAndRedirect = useCallback(() => {
    clearAffiliateToken();
    setToken(null);
    setData(null);
    void navigate({ to: "/affiliate/login", replace: true });
  }, [navigate]);

  const load = useCallback(async () => {
    const validToken = getValidAffiliateToken();
    if (!validToken) {
      logoutAndRedirect();
      return;
    }
    setToken(validToken);
    setError("");
    try {
      const res = await getAffiliateDashboard({ data: { token: validToken } });
      setData(res);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not load dashboard.";
      if (/expired|invalid|malformed|account|token/i.test(msg)) {
        logoutAndRedirect();
        return;
      }
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [logoutAndRedirect]);

  useEffect(() => {
    void load();
  }, [load]);

  // Automatically log out and redirect if the 30-day token expires while the tab stays open.
  useEffect(() => {
    if (!data?.expiresAt) return;
    const msLeft = data.expiresAt - Date.now();
    if (msLeft <= 0) {
      logoutAndRedirect();
      return;
    }
    const check = window.setInterval(() => {
      if (!getValidAffiliateToken() || data.expiresAt <= Date.now()) {
        logoutAndRedirect();
      }
    }, 60_000);
    return () => window.clearInterval(check);
  }, [data?.expiresAt, logoutAndRedirect]);

  return (
    <div className="flex min-h-screen flex-col bg-secondary">
      <Header />
      <main className="mx-auto w-full max-w-7xl flex-1 px-5 pt-28 pb-16 sm:pt-32">
        {loading ? (
          <div className="rounded-2xl bg-card p-10 text-center text-muted-foreground shadow-warm">
            Loading your Affiliate Dashboard...
          </div>
        ) : error ? (
          <div className="rounded-2xl bg-card p-8 text-center shadow-warm">
            <p className="text-destructive">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className="mt-4 rounded-full bg-primary px-6 py-2.5 text-sm font-semibold text-primary-foreground"
            >
              Try Again
            </button>
          </div>
        ) : data && token ? (
          <div>
            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.25em] text-earth">
                  Haryanvi Swad Affiliate Portal
                </p>
                <h1 className="font-display text-3xl font-bold text-primary sm:text-4xl">
                  {data.user.name} · <span className="text-earth">{data.affiliate.code}</span>
                </h1>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void load()}
                  className="rounded-full border border-border bg-card px-4 py-2 text-sm font-semibold text-foreground transition hover:bg-background"
                >
                  Refresh
                </button>
                <button
                  type="button"
                  onClick={logoutAndRedirect}
                  className="rounded-full border border-destructive/40 bg-card px-4 py-2 text-sm font-semibold text-destructive transition hover:bg-destructive hover:text-white"
                >
                  Logout
                </button>
              </div>
            </div>

            <nav aria-label="Affiliate sections" className="mb-8 flex flex-wrap gap-2 rounded-2xl bg-card p-2 shadow-warm">
              {DASHBOARD_TABS.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  aria-current={tab === t.id ? "page" : undefined}
                  onClick={() => setTab(t.id)}
                  className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                    tab === t.id ? "bg-primary text-primary-foreground" : "text-foreground hover:bg-secondary"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </nav>

            {tab === "dashboard" && <OverviewPanel data={data} onNavigate={setTab} />}
            {tab === "links" && <LinksPanel data={data} />}
            {tab === "products" && <ProductsPanel data={data} />}
            {tab === "orders" && <OrdersPanel orders={data.orders} />}
            {tab === "commissions" && <CommissionsPanel commissions={data.commissions} stats={data.stats} />}
            {tab === "profile" && (
              <ProfilePanel
                data={data}
                token={token}
                onProfileSaved={(name, phone) =>
                  setData((prev) => (prev ? { ...prev, user: { ...prev.user, name, phone } } : prev))
                }
                onLogout={logoutAndRedirect}
                onAuthExpired={logoutAndRedirect}
              />
            )}
          </div>
        ) : null}
      </main>
      <Footer />
    </div>
  );
}
