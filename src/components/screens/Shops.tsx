"use client";
import { useMemo, useState } from "react";
import { shopBalance } from "@/lib/totals";
import { useI18n } from "@/lib/i18n";
import { useStore } from "../store";
import { go } from "../router";
import { Button, Card, Empty, Icon, Money } from "../ui";
import { ShopForm } from "./ShopForm";

/** List of material shops with what is still owed to each. Lives as a tab on the Contractors screen. */
export function ShopsList() {
  const { shops, expenses, shopPayments, categories, canWrite } = useStore();
  const { t } = useI18n();
  const [adding, setAdding] = useState(false);
  const balances = useMemo(
    () => shops.map((s) => shopBalance(s, expenses, shopPayments)).sort((a, b) => b.due - a.due || a.shop.name.localeCompare(b.shop.name)),
    [shops, expenses, shopPayments],
  );
  const totalDue = balances.reduce((s, b) => s + Math.max(0, b.due), 0);

  if (adding) return <ShopForm onDone={() => setAdding(false)} />;

  return (
    <div>
      {balances.length > 0 && (
        <div className="mb-3 flex items-baseline justify-between rounded-2xl bg-ink px-4 py-3 text-page">
          <span className="text-sm opacity-80">{t("Owed to shops")}</span>
          <Money value={totalDue} className="text-xl font-bold" />
        </div>
      )}
      {canWrite && (
        <Button className="mb-3 w-full" onClick={() => setAdding(true)}>
          <Icon name="plus" /> {t("Add shop")}
        </Button>
      )}
      {balances.length === 0 ? (
        <Empty title={t("No shops yet")}>{t("Add the cement, steel or hardware shops you buy from, especially the ones that give material on credit.")}</Empty>
      ) : (
        <div className="space-y-2">
          {balances.map((b) => (
            <Card key={b.shop.id} onClick={() => go(`/shop/${b.shop.id}`)} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[17px] font-semibold">{b.shop.name}</p>
                <p className="text-[13px] text-ink-soft">
                  {t(categories.find((c) => c.id === b.shop.category_id)?.name ?? "")}
                  {b.creditBills.length + b.cashPurchases.length > 0 && ` · ${t("{n} purchases", { n: b.creditBills.length + b.cashPurchases.length })}`}
                </p>
              </div>
              <div className="text-right">
                <Money value={b.due} className={`text-lg font-bold ${b.due > 0 ? "" : "text-ink-soft"}`} />
                <p className="text-[11px] text-ink-soft">{t("to pay")}</p>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
