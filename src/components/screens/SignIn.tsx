"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { Button, Field, Input } from "../ui";
import { LanguageSwitch, useI18n } from "@/lib/i18n";

// Google sign-in needs a Google OAuth client set up in Supabase first (README step 4).
// Until then the button stays hidden, so nobody hits "provider is not enabled".
const googleEnabled = process.env.NEXT_PUBLIC_GOOGLE_SIGNIN === "true";

type Mode = "signIn" | "signUp" | "forgot" | "link";

export function SignIn() {
  const { t } = useI18n();
  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const redirectTo = typeof window !== "undefined" ? window.location.origin : undefined;

  function friendly(msg: string): string {
    if (/invalid login credentials/i.test(msg)) return t("Wrong email or password. If you never set a password, tap Forgot password.");
    if (/email not confirmed/i.test(msg)) return t("Please open the confirmation email we sent you first (only needed once).");
    if (/already registered|already exists/i.test(msg)) return t("This email already has an account. Sign in instead.");
    if (/rate limit/i.test(msg)) return t("Too many emails just now. Please wait a few minutes and try again.");
    return msg;
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const db = supabase().auth;
    const addr = email.trim();
    let err: { message: string } | null = null;
    if (mode === "signIn") {
      ({ error: err } = await db.signInWithPassword({ email: addr, password }));
    } else if (mode === "signUp") {
      const res = await db.signUp({ email: addr, password, options: { emailRedirectTo: redirectTo } });
      err = res.error;
      if (!err && !res.data.session) setSent(t("We sent a confirmation link to {email}. Open it once, and after that just sign in with your password.", { email: addr }));
    } else if (mode === "forgot") {
      ({ error: err } = await db.resetPasswordForEmail(addr, { redirectTo }));
      if (!err) setSent(t("We sent a link to {email}. Open it to set a new password.", { email: addr }));
    } else {
      ({ error: err } = await db.signInWithOtp({ email: addr, options: { emailRedirectTo: redirectTo } }));
      if (!err) setSent(t("We sent a sign-in link to {email}. Open it on this phone to continue.", { email: addr }));
    }
    setBusy(false);
    if (err) setError(friendly(err.message));
  }

  async function google() {
    setError(null);
    const { error } = await supabase().auth.signInWithOAuth({ provider: "google", options: { redirectTo } });
    if (error) setError(error.message);
  }

  const title = { signIn: t("Sign in"), signUp: t("Create account"), forgot: t("Forgot password"), link: t("Email me a sign-in link") }[mode];
  const submitLabel = {
    signIn: t("Sign in"),
    signUp: t("Create account"),
    forgot: t("Send reset link"),
    link: t("Email me a sign-in link"),
  }[mode];
  const needsPassword = mode === "signIn" || mode === "signUp";

  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6 py-8">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-brand text-3xl text-white shadow">🏠</div>
        <h1 className="text-2xl font-bold">{t("House Expenses")}</h1>
        <p className="mt-1 text-ink-soft">{t("Every rupee spent on building the house, in one place.")}</p>
        <LanguageSwitch className="mt-4" />
      </div>

      {sent ? (
        <div className="rounded-2xl border border-line bg-surface p-5 text-center">
          <p className="font-semibold">{t("Check your email")}</p>
          <p className="mt-1 text-sm text-ink-soft">{sent}</p>
          <Button
            variant="ghost"
            className="mt-3"
            onClick={() => {
              setSent(null);
              setMode("signIn");
            }}
          >
            {t("Back to sign in")}
          </Button>
        </div>
      ) : (
        <div className="space-y-4">
          {mode !== "signIn" && mode !== "signUp" ? (
            <h2 className="text-lg font-semibold">{title}</h2>
          ) : (
            <div className="grid grid-cols-2 rounded-xl bg-muted p-1 text-sm font-semibold">
              {(["signIn", "signUp"] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setMode(m);
                    setError(null);
                  }}
                  className={`rounded-lg py-2 ${mode === m ? "bg-surface text-ink shadow-sm" : "text-ink-soft"}`}
                >
                  {m === "signIn" ? t("Sign in") : t("Create account")}
                </button>
              ))}
            </div>
          )}

          <form onSubmit={submit} className="space-y-3">
            <Field label={t("Email")}>
              <Input type="email" required autoComplete="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </Field>
            {needsPassword && (
              <Field label={t("Password")} hint={mode === "signUp" ? t("At least 6 characters. You'll stay signed in on this phone.") : undefined}>
                <Input
                  type="password"
                  required
                  minLength={6}
                  autoComplete={mode === "signUp" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              </Field>
            )}
            <Button type="submit" className="w-full min-h-12" disabled={busy}>
              {busy ? "…" : submitLabel}
            </Button>
          </form>

          <div className="flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm">
            {mode === "signIn" && (
              <button type="button" className="font-medium text-brand" onClick={() => setMode("forgot")}>
                {t("Forgot password?")}
              </button>
            )}
            {mode !== "link" && (
              <button type="button" className="font-medium text-brand" onClick={() => setMode("link")}>
                {t("Sign in with an email link instead")}
              </button>
            )}
            {(mode === "forgot" || mode === "link") && (
              <button type="button" className="font-medium text-brand" onClick={() => setMode("signIn")}>
                {t("Back to sign in")}
              </button>
            )}
          </div>

          {googleEnabled && (
            <>
              <div className="flex items-center gap-3 text-xs text-ink-faint">
                <div className="h-px flex-1 bg-line" /> {t("or")} <div className="h-px flex-1 bg-line" />
              </div>
              <Button variant="secondary" className="w-full" onClick={google}>
                {t("Continue with Google")}
              </Button>
            </>
          )}
        </div>
      )}
      {error && <p className="mt-4 text-center text-sm text-red-600">{error}</p>}
      <p className="mt-8 text-center text-xs text-ink-faint">{t("Only people invited by the owner can see the house data.")}</p>
    </main>
  );
}
