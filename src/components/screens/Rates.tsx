"use client";
import { useMemo } from "react";
import { materialRates } from "@/lib/totals";
import { formatDate, formatINR } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useStore } from "../store";
import { back, go } from "../router";
import { Badge, Card, Empty, Header } from "../ui";

/** What you paid per bag / kg / load for each material, to compare shops and spot price rises. */
export function Rates() {
  const { expenses, categories, shops } = useStore();
  const { t, locale } = useI18n();
  const rates = useMemo(() => materialRates(expenses), [expenses]);
  const cat = (id: string) => t(categories.find((c) => c.id === id)?.name ?? "");
  const shopName = (id?: string | null) => shops.find((s) => s.id === id)?.name;

  return (
    <div>
      <Header title={t("Material rates")} onBack={() => back("/")} />
      {rates.length === 0 ? (
        <Empty title={t("No rates yet")}>{t("When you add a purchase, tap “Quantity × rate” (e.g. 50 bags × ₹380). Rates show up here.")}</Empty>
      ) : (
        <div className="space-y-3">
          {rates.map((r) => (
            <Card key={`${r.categoryId}|${r.unit}`}>
              <div className="flex items-baseline justify-between gap-2">
                <p className="text-[17px] font-semibold">
                  {cat(r.categoryId)} <span className="text-sm font-normal text-ink-soft">/ {r.unit}</span>
                </p>
                <p className="text-sm text-ink-soft">{t("{n} purchases", { n: r.count })}</p>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-muted p-2">
                  <p className="text-[11px] text-ink-soft">{t("Last paid")}</p>
                  <p className="font-bold">{formatINR(Number(r.last.rate))}</p>
                </div>
                <div className="rounded-lg bg-muted p-2">
                  <p className="text-[11px] text-ink-soft">{t("Average")}</p>
                  <p className="font-bold">{formatINR(r.avgRate)}</p>
                </div>
                <div className="rounded-lg bg-emerald-50 p-2 dark:bg-emerald-950">
                  <p className="text-[11px] text-ink-soft">{t("Lowest")}</p>
                  <p className="font-bold text-emerald-700 dark:text-emerald-400">{formatINR(r.minRate)}</p>
                </div>
              </div>
              {shopName(r.cheapest.shop_id) && <p className="mt-2 text-xs text-ink-soft">{t("Lowest from {shop}", { shop: shopName(r.cheapest.shop_id)! })}</p>}
              <ul className="mt-3 divide-y divide-line text-sm">
                {r.purchases.slice(0, 6).map((e) => (
                  <li key={e.id}>
                    <button onClick={() => go(`/entry/${e.id}`)} className="flex w-full items-center gap-2 py-2 text-left">
                      <span className="w-24 shrink-0 text-ink-soft">{formatDate(e.expense_date, locale)}</span>
                      <span className="min-w-0 flex-1 truncate">
                        {e.quantity} × {formatINR(Number(e.rate))}
                        {shopName(e.shop_id) ? ` · ${shopName(e.shop_id)}` : e.paid_to ? ` · ${e.paid_to}` : ""}
                      </span>
                      {Number(e.rate) === r.minRate && <Badge tone="green">{t("Lowest")}</Badge>}
                      {Number(e.rate) === r.maxRate && r.maxRate !== r.minRate && <Badge tone="red">{t("Highest")}</Badge>}
                    </button>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
