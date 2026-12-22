"use client";
import { useMemo, useState } from "react";
import { contractorBalance } from "@/lib/totals";
import { formatINR } from "@/lib/format";
import { balanceRows, BALANCE_HEADERS, downloadCsv, downloadXlsx } from "@/lib/export";
import { useStore } from "../store";
import { go } from "../router";
import { Badge, Button, Card, Empty, Header, Icon, Money, ProgressBar } from "../ui";
import { ContractorForm } from "./ContractorForm";
import { ShopsList } from "./Shops";
import { cx } from "../ui";
import { useI18n } from "@/lib/i18n";

export function Contractors({ tab }: { tab?: string | null }) {
  const { contractors, expenses, categories, isOwner, v2 } = useStore();
  const showShops = v2 && tab === "shops";
  const { t } = useI18n();
  const [adding, setAdding] = useState(false);
  const [showInactive, setShowInactive] = useState(false);

  const balances = useMemo(
    () => contractors.map((c) => contractorBalance(c, expenses)).sort((a, b) => Number(b.contractor.is_active) - Number(a.contractor.is_active) || b.balance - a.balance),
    [contractors, expenses],
  );
  const shown = balances.filter((b) => showInactive || b.contractor.is_active);
  const totalDue = balances.filter((b) => b.contractor.is_active).reduce((s, b) => s + Math.max(0, b.balance), 0);
  const catName = (id: string | null) => t(categories.find((c) => c.id === id)?.name ?? "");

  function exportAs(kind: "csv" | "xlsx") {
    const name = `contractor-balances-${new Date().toISOString().slice(0, 10)}.${kind}`;
    const rows = balanceRows(balances, categories);
    if (kind === "csv") downloadCsv(name, BALANCE_HEADERS, rows);
    else void downloadXlsx(name, BALANCE_HEADERS, rows);
  }

  if (adding) return <ContractorForm onDone={() => setAdding(false)} />;

  const tabs = v2 && (
    <div className="mb-3 grid grid-cols-2 rounded-xl bg-muted p-1 text-sm font-semibold">
      {(
        [
          ["", t("Contractors")],
          ["shops", t("Shops")],
        ] as const
      ).map(([k, label]) => (
        <button
          key={k}
          onClick={() => go("/contractors", { tab: k || undefined })}
          className={cx("rounded-lg py-2", (k === "shops") === showShops ? "bg-surface text-ink shadow-sm" : "text-ink-soft")}
        >
          {label}
        </button>
      ))}
    </div>
  );

  if (showShops) {
    return (
      <div>
        <Header title={t("Shops")} />
        {tabs}
        <ShopsList />
      </div>
    );
  }

  return (
    <div>
      <Header
        title={t("Contractors")}
        action={
          balances.length > 0 && (
            <Button variant="ghost" className="px-2" onClick={() => exportAs("xlsx")}>
              <Icon name="download" /> <span className="text-sm">Excel</span>
            </Button>
          )
        }
      />
      {tabs}
      {balances.length > 0 && (
        <div className="mb-3 flex items-baseline justify-between rounded-2xl bg-ink px-4 py-3 text-page">
          <span className="text-sm opacity-80">{t("Total balance due")}</span>
          <Money value={totalDue} className="text-xl font-bold" />
        </div>
      )}

      {isOwner && (
        <Button className="mb-3 w-full" onClick={() => setAdding(true)}>
          <Icon name="plus" /> {t("Add contractor")}
        </Button>
      )}

      {balances.length === 0 ? (
        <Empty title={t("No contractors yet")}>
          {isOwner ? t("Add your mason, plumber, carpenter or electrician with the agreed amount for the work.") : t("The owner hasn't added any contractors yet.")}
        </Empty>
      ) : (
        <div className="space-y-2">
          {shown.map((b) => (
            <Card key={b.contractor.id} onClick={() => go(`/contractor/${b.contractor.id}`)} className={b.contractor.is_active ? "" : "opacity-60"}>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-[17px] font-semibold">{b.contractor.name}</p>
                  <p className="text-[13px] text-ink-soft">
                    {catName(b.contractor.category_id)}
                    {!b.contractor.is_active && t(" · finished")}
                  </p>
                </div>
                <div className="text-right">
                  {b.overPaid ? (
                    <Badge tone="red">{t("Over by {amount}", { amount: formatINR(-b.balance) })}</Badge>
                  ) : (
                    <>
                      <Money value={b.balance} className="text-lg font-bold" />
                      <p className="text-[11px] text-ink-soft">{t("balance due")}</p>
                    </>
                  )}
                </div>
              </div>
              {b.agreed > 0 && (
                <div className="mt-3">
                  <ProgressBar ratio={b.paid / b.agreed} level={b.overPaid ? "over" : b.paid / b.agreed > 0.9 ? "warn" : "ok"} />
                  <div className="mt-1 flex justify-between text-[12px] text-ink-soft">
                    <span>{t("Paid {amount}", { amount: formatINR(b.paid) })}</span>
                    <span>{t("Agreed {amount}", { amount: formatINR(b.agreed) })}</span>
                  </div>
                </div>
              )}
            </Card>
          ))}
          {balances.some((b) => !b.contractor.is_active) && (
            <Button variant="ghost" className="w-full" onClick={() => setShowInactive((s) => !s)}>
              {t(showInactive ? "Hide finished contractors" : "Show finished contractors")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
