"use client";
import { useState } from "react";
import { contractorBalance } from "@/lib/totals";
import { formatDate, formatINR } from "@/lib/format";
import { ENTRY_TYPE_LABEL, PAYMENT_MODE_LABEL } from "@/lib/types";
import { useStore } from "../store";
import { back, go } from "../router";
import { Badge, Button, Card, Empty, Header, Icon, Money, ProgressBar, SectionTitle, TotalLine } from "../ui";
import { ContractorForm } from "./ContractorForm";
import { useI18n } from "@/lib/i18n";

export function ContractorDetail({ id }: { id: string }) {
  const { contractors, expenses, categories, isOwner, canWrite, nameOf } = useStore();
  const { t, locale } = useI18n();
  const [editing, setEditing] = useState(false);
  const c = contractors.find((x) => x.id === id);

  if (!c) {
    return (
      <div>
        <Header title={t("Contractor")} onBack={() => back("/contractors")} />
        <p className="text-ink-soft">{t("Not found.")}</p>
      </div>
    );
  }
  if (editing) return <ContractorForm existing={c} onDone={() => setEditing(false)} />;

  const b = contractorBalance(c, expenses);
  const catRaw = categories.find((x) => x.id === c.category_id)?.name;
  const cat = catRaw ? t(catRaw) : undefined;

  return (
    <div>
      <Header
        title={c.name}
        onBack={() => back("/contractors")}
        action={
          isOwner && (
            <Button variant="ghost" className="px-2" onClick={() => setEditing(true)} aria-label={t("Edit contractor")}>
              <Icon name="edit" />
            </Button>
          )
        }
      />
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm text-ink-soft">
        {cat && <Badge>{cat}</Badge>}
        {!c.is_active && <Badge tone="green">{t("Work finished")}</Badge>}
        {c.start_date && <span>{t("Since {date}", { date: formatDate(c.start_date, locale) })}</span>}
        {c.phone && (
          <a href={`tel:${c.phone}`} className="inline-flex items-center gap-1 font-medium text-brand">
            <Icon name="phone" className="h-4 w-4" /> {c.phone}
          </a>
        )}
      </div>
      {c.work_description && <p className="mb-3 text-[15px]">{c.work_description}</p>}

      <Card>
        <p className="text-[13px] text-ink-soft">{t(b.overPaid ? "Paid above agreed" : "Balance due")}</p>
        <Money value={Math.abs(b.balance)} className={`block text-4xl font-bold ${b.overPaid ? "text-red-600" : ""}`} />
        {b.agreed > 0 && (
          <div className="mt-3">
            <ProgressBar ratio={b.paid / b.agreed} level={b.overPaid ? "over" : b.paid / b.agreed > 0.9 ? "warn" : "ok"} />
          </div>
        )}
        <div className="mt-3 divide-y divide-line">
          {c.revised_amount != null && c.revised_amount !== c.agreed_amount ? (
            <>
              <TotalLine label={t("Originally agreed")} value={c.agreed_amount} />
              <TotalLine label={t("Revised agreed")} value={c.revised_amount} />
            </>
          ) : (
            <TotalLine label={t("Agreed")} value={b.agreed} />
          )}
          <TotalLine label={b.payments.length === 1 ? t("Paid (1 payment)") : t("Paid ({n} payments)", { n: b.payments.length })} value={b.paid} tone="green" />
        </div>
      </Card>

      {canWrite && c.is_active && (
        <Button className="mt-3 w-full min-h-12" onClick={() => go("/add", { contractor: c.id })}>
          <Icon name="plus" /> {t("Record a payment to {name}", { name: c.name.split(" ")[0] })}
        </Button>
      )}

      <SectionTitle>{t("Payment history")}</SectionTitle>
      {b.payments.length === 0 ? (
        <Empty title={t("No payments yet")} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          {b.payments.map((p) => (
            <button key={p.id} onClick={() => go(`/entry/${p.id}`)} className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-b-0 hover:bg-muted">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold">{formatDate(p.expense_date, locale)}</span>
                  <Badge tone={p.entry_type === "final" ? "green" : "brand"}>{t(ENTRY_TYPE_LABEL[p.entry_type])}</Badge>
                </div>
                <p className="truncate text-[13px] text-ink-soft">
                  {[p.payment_mode ? t(PAYMENT_MODE_LABEL[p.payment_mode]) : null, p.paid_by_user_id ? t("by {name}", { name: t(nameOf(p.paid_by_user_id)) }) : null, p.note]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <Money value={p.amount} className="text-[17px] font-bold" />
            </button>
          ))}
          <div className="flex justify-between bg-muted px-4 py-2 text-sm font-semibold">
            <span>{t("Total paid")}</span>
            <span>{formatINR(b.paid)}</span>
          </div>
        </div>
      )}
    </div>
  );
}
