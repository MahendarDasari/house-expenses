"use client";
import { useI18n } from "@/lib/i18n";
import { useStore } from "../store";

/** Tells the owner which SQL files still need running for phases and stock to appear. */
export function DashboardUpdateNotice() {
  const { v2 } = useStore();
  const { t } = useI18n();
  return (
    <div className="mb-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
      <p className="font-semibold">{t("One-time database update needed for phases and stock")}</p>
      <p className="mt-1">
        {t(
          v2
            ? "In Supabase, open SQL Editor → New query, paste supabase/migrations/003_dashboard.sql and press Run. Your entries are not changed."
            : "In Supabase, open SQL Editor → New query, paste and run supabase/migrations/002_site_features.sql, then do the same with 003_dashboard.sql. Your entries are not changed.",
        )}
      </p>
    </div>
  );
}
