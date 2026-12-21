"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Button, Input } from "../ui";
import { LanguageSwitch, useI18n } from "@/lib/i18n";

// Google sign-in needs a Google OAuth client set up in Supabase first (README step 4).
// Until then the button stays hidden, so nobody hits "provider is not enabled".
const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === "true";

export function SignIn() {
  const { t } = useI18n();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const redirectTo = typeof window !== "undefined" ? window.location.origin : undefined;

  async function google() {
    setError(null);
    const { error } = await supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (error) setError(error.message);
  }

  async function emailLink(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const { error } = await supabase().auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: redirectTo } });
    setBusy(false);
    if (error) setError(error.message);
    else setSent(true);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <div className="mb-8 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand text-3xl text-white shadow">🏠</div>
        <h1 className="text-2xl font-bold">{t("House Expenses")}</h1>
        <p className="mt-1 text-ink-soft">{t("Every rupee spent on building the house, in one place.")}</p>
        <LanguageSwitch className="mt-4" />
      </div>

      {sent ? (
        <div className="rounded-2xl border border-line bg-surface p-5 text-center">
          <p className="font-semibold">{t("Check your email")}</p>
          <p className="mt-1 text-sm text-ink-soft">
            {t("We sent a sign-in link to {email}. Open it on this phone to continue.", { email })}
          </p>
          <Button variant="ghost" className="mt-3" onClick={() => setSent(false)}>
            {t("Use a different email")}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {googleEnabled && (
          <>
          <Button variant="secondary" className="w-full" onClick={google}>
            <svg viewBox="0 0 48 48" className="h-5 w-5" aria-hidden>
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
              <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
            </svg>
            {t("Continue with Google")}
          </Button>
          <div className="flex items-center gap-3 text-xs text-ink-faint">
            <div className="h-px flex-1 bg-line" /> {t("or")} <div className="h-px flex-1 bg-line" />
          </div>
          </>
          )}
          <form onSubmit={emailLink} className="space-y-3">
            <Input type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button type="submit" className="w-full" disabled={busy}>
              {busy ? t("Sending…") : t("Email me a sign-in link")}
            </Button>
          </form>
        </div>
      )}
      {error && <p className="mt-4 text-center text-sm text-red-600">{error}</p>}
      <p className="mt-8 text-center text-xs text-ink-faint">{t("Only people invited by the owner can see the house data.")}</p>
    </main>
  );
}
