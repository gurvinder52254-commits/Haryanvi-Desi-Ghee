import { createFileRoute, useNavigate } from "@tanstack/react-router";
import emailjs from "@emailjs/browser";
import { useEffect, useState, type FormEvent } from "react";
import { Header, Footer } from "@/components/site-layout";
import {
  affiliateRegister,
  getValidAffiliateToken,
  requestAffiliateSignupOtp,
  saveAffiliateToken,
  AFFILIATE_TIERS,
} from "@/lib/affiliate";

export const Route = createFileRoute("/affiliate/signup")({
  head: () => ({
    meta: [
      { title: "Affiliate Signup – Haryanvi Swad" },
      { name: "robots", content: "noindex, nofollow" },
    ],
  }),
  component: AffiliateSignupPage,
});

const FIELD =
  "mt-1.5 w-full rounded-xl border border-border bg-background px-4 py-3 text-base text-foreground outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20";

const EMAILJS_SERVICE_ID = import.meta.env["VITE_EMAILJS_SERVICE_ID"] || "";
const EMAILJS_TEMPLATE_ID = import.meta.env["VITE_EMAILJS_TEMPLATE_ID"] || "template_xv6pw2p";
const EMAILJS_PUBLIC_KEY = import.meta.env["VITE_EMAILJS_PUBLIC_KEY"] || "";

function AffiliateSignupPage() {
  const navigate = useNavigate();
  const [step, setStep] = useState<"details" | "otp">("details");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [cooldown, setCooldown] = useState(0);
  const [info, setInfo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (getValidAffiliateToken()) {
      void navigate({ to: "/affiliate", replace: true });
    }
  }, [navigate]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = window.setTimeout(() => setCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [cooldown]);

  async function sendOtp() {
    setError("");
    setInfo("");
    setBusy(true);
    try {
      const res = await requestAffiliateSignupOtp({ data: { email } });
      if (!res.sentByServer) {
        if (!EMAILJS_SERVICE_ID || !EMAILJS_PUBLIC_KEY) {
          throw new Error(
            "EmailJS Service ID / Public Key configured nahi hai (.env ya Render mein VITE_EMAILJS_SERVICE_ID aur VITE_EMAILJS_PUBLIC_KEY add karein).",
          );
        }
        await emailjs.send(
          EMAILJS_SERVICE_ID,
          EMAILJS_TEMPLATE_ID,
          {
            email: email.trim(),
            passcode: res.otpCode,
            time: res.expiryTime,
          },
          { publicKey: EMAILJS_PUBLIC_KEY },
        );
      }
      setCooldown(30);
      setStep("otp");
      setInfo(`6-digit verification code ${email.trim()} par bhej diya gaya hai (valid till ${res.expiryTime}).`);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "OTP bhejne mein error aaya, dobara try karein.");
    } finally {
      setBusy(false);
    }
  }

  async function onDetailsSubmit(e: FormEvent) {
    e.preventDefault();
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    await sendOtp();
  }

  async function onVerifySubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    setBusy(true);
    try {
      const res = await affiliateRegister({
        data: { name, email, phone, password, otp: otp.trim() },
      });
      saveAffiliateToken(res.token, res.expiresAt);
      await navigate({ to: "/affiliate", replace: true });
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "OTP verify nahi ho saka. Dobara check karein.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-secondary">
      <Header />
      <main className="flex flex-1 items-center justify-center px-5 pt-28 pb-16 sm:pt-32">
        <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-7 shadow-warm sm:p-9">
          <p className="text-xs font-semibold uppercase tracking-[0.25em] text-earth">Earn up to 20% Commission</p>
          <h1 className="mt-2 font-display text-3xl font-bold text-primary sm:text-4xl">
            {step === "details" ? "Haryanvi Swad Affiliate Program" : "Verify Email OTP"}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {step === "details"
              ? "Ab ghar baithe hamare products promote karke earning karein — har successful order par 10% se 20% tak commission paayein."
              : `Email verification ke liye ${email.trim()} par bheja gaya 6-digit OTP enter karein.`}
          </p>

          {step === "details" && (
            <div className="mt-5 rounded-xl border border-gold/40 bg-secondary/70 p-4">
              <div className="grid gap-2 sm:grid-cols-3">
                {AFFILIATE_TIERS.map((t) => (
                  <div key={t.id} className="rounded-lg border border-border bg-card px-3 py-2 text-center">
                    <p className="text-xs font-bold text-primary">
                      {t.badge} {t.name}
                    </p>
                    <p className="text-[11px] text-muted-foreground">{t.salesLabel}</p>
                    <p className="mt-0.5 text-xs font-bold text-earth">{t.percent}% Commission</p>
                  </div>
                ))}
              </div>
              <ul className="mt-3 grid gap-1 text-xs text-foreground/85 sm:grid-cols-2">
                <li>✅ Personal Affiliate Link</li>
                <li>✅ Har successful order par commission</li>
                <li>✅ No Joining Fees</li>
                <li>✅ Performance-based earning</li>
              </ul>
            </div>
          )}

          {step === "details" ? (
            <form onSubmit={onDetailsSubmit} className="mt-6 space-y-4">
              <label className="block text-sm font-semibold text-primary">
                Full Name
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Your full name"
                  className={FIELD}
                />
              </label>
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
                WhatsApp / Phone <span className="font-normal text-muted-foreground">(optional)</span>
                <input
                  type="tel"
                  maxLength={20}
                  autoComplete="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className={FIELD}
                />
              </label>
              <label className="block text-sm font-semibold text-primary">
                Password
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className={FIELD}
                />
              </label>
              <label className="block text-sm font-semibold text-primary">
                Confirm Password
                <input
                  type="password"
                  required
                  minLength={6}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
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
                {busy ? "Sending OTP..." : "Send OTP & Continue"}
              </button>
            </form>
          ) : (
            <form onSubmit={onVerifySubmit} className="mt-6 space-y-4">
              {info && (
                <p role="status" className="rounded-xl bg-whatsapp/10 px-4 py-3 text-sm font-medium text-whatsapp">
                  {info}
                </p>
              )}
              <label className="block text-sm font-semibold text-primary">
                6-Digit OTP
                <input
                  type="text"
                  inputMode="numeric"
                  pattern="\d{6}"
                  maxLength={6}
                  required
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="6-digit OTP enter karein"
                  className={`${FIELD} text-center font-mono text-xl tracking-[0.35em]`}
                />
              </label>

              {error && (
                <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm font-medium text-destructive">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={busy || otp.length !== 6}
                className="w-full rounded-full bg-primary px-6 py-3.5 font-semibold text-primary-foreground transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {busy ? "Verifying OTP..." : "Verify OTP & Create Account"}
              </button>

              <div className="flex items-center justify-between pt-2 text-sm">
                <button
                  type="button"
                  onClick={() => {
                    setStep("details");
                    setOtp("");
                    setError("");
                    setInfo("");
                  }}
                  className="font-semibold text-muted-foreground hover:text-primary"
                >
                  ← Change Email
                </button>
                <button
                  type="button"
                  disabled={busy || cooldown > 0}
                  onClick={() => void sendOtp()}
                  className="font-semibold text-earth hover:underline disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {cooldown > 0 ? `Resend OTP (${cooldown}s)` : "Resend OTP"}
                </button>
              </div>
            </form>
          )}

          <div className="mt-6 border-t border-border pt-5 text-center text-sm text-muted-foreground">
            Already registered?{" "}
            <a href="/affiliate/login" className="font-semibold text-primary underline decoration-gold underline-offset-4 hover:text-earth">
              Login here
            </a>
          </div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
