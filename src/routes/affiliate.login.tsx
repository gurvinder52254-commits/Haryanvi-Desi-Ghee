import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { Header, Footer } from "@/components/site-layout";
import { affiliateLogin, getValidAffiliateToken, saveAffiliateToken } from "@/lib/affiliate";

export const Route = createFileRoute("/affiliate/login")({
  head: () => ({
    meta: [
      { title: "Affiliate Login – Haryanvi Swad" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AffiliateLoginPage,
});

const FIELD =
  "mt-1.5 w-full rounded-xl border border-border bg-background px-4 py-3 text-base text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20";

function AffiliateLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (getValidAffiliateToken()) {
      void navigate({ to: "/affiliate", replace: true });
    }
  }, [navigate]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await affiliateLogin({ data: { email, password } });
      saveAffiliateToken(res.token, res.expiresAt);
      await navigate({ to: "/affiliate", replace: true });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Login failed. Please check your details.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-secondary">
      <Header />
      <main className="flex flex-1 items-center justify-center px-5 pt-28 pb-16 sm:pt-32">
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-7 shadow-warm sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-earth">Haryanvi Swad Affiliate</p>
          <h1 className="mt-2 font-display text-3xl font-bold text-primary sm:text-4xl">Affiliate Login</h1>
          <p className="mt-2 text-sm text-muted-foreground">
            Log in to track your clicks, orders, tier progress (10%–20%), and commission on every successful sale.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <label className="block text-sm font-semibold text-primary">
              Email Address
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className={FIELD}
              />
            </label>
            <label className="block text-sm font-semibold text-primary">
              Password
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className={FIELD}
              />
            </label>

            {error && (
              <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-full bg-primary px-6 py-3.5 font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {busy ? "Logging in..." : "Login to Dashboard"}
            </button>
          </form>

          <div className="mt-6 border-t border-border pt-5 text-center text-sm text-muted-foreground">
            New creator or partner?{" "}
            <a href="/affiliate/signup" className="font-semibold text-primary underline decoration-gold underline-offset-4 hover:text-earth">
              Create Affiliate Account
            </a>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
