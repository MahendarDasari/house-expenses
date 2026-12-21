"use client";
import { useState } from "react";
import { supabase } from "@/lib/supabase";
import { useI18n } from "@/lib/i18n";
import { Button, Field, Input } from "../ui";

/** Shown after opening a "forgot password" email link. */
export function ResetPassword({ onDone }: { onDone: () => void }) {
  const { t } = useI18n();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-6">
      <h1 className="text-2xl font-bold">{t("Set a new password")}</h1>
      <form
        className="mt-6 space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          const { error } = await supabase().auth.updateUser({ password: pw });
          setBusy(false);
          if (error) setError(error.message);
          else onDone();
        }}
      >
        <Field label={t("New password (6+ characters)")}>
          <Input type="password" autoComplete="new-password" minLength={6} required value={pw} onChange={(e) => setPw(e.target.value)} />
        </Field>
        <Button type="submit" className="w-full min-h-12" disabled={busy}>
          {t("Save")}
        </Button>
        {error && <p className="text-sm text-red-600">{error}</p>}
      </form>
    </main>
  );
}
