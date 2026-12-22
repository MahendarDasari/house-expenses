"use client";
import { useState } from "react";
import { contractorBalance, stageStatuses } from "@/lib/totals";
import { contractorStatement, whatsappUrl } from "@/lib/share";
import { deleteStage, saveStage } from "@/lib/data";
import type { ContractorStage } from "@/lib/types";
import { formatDate, formatINR } from "@/lib/format";
import { ENTRY_TYPE_LABEL, PAYMENT_MODE_LABEL } from "@/lib/types";
import { useStore } from "../store";
import { back, go } from "../router";
import { Badge, Button, Card, Empty, Header, Icon, Input, Money, ProgressBar, SectionTitle, TotalLine } from "../ui";
import { ContractorForm } from "./ContractorForm";
import { useI18n } from "@/lib/i18n";

export function ContractorDetail({ id }: { id: string }) {
  const { project, contractors, expenses, categories, isOwner, canWrite, nameOf, v2, stages } = useStore();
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
      {c.rate_type === "per_unit" && c.rate && c.quantity && (
        <p className="mb-3 text-sm text-ink-soft">
          {t("{qty} {unit} × {rate}", { qty: c.quantity, unit: c.unit ?? "", rate: formatINR(c.rate) })}
        </p>
      )}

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

      <a
        href={whatsappUrl(contractorStatement(b, project.name, t), c.phone)}
        target="_blank"
        rel="noreferrer"
        className="mt-2 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-[15px] font-semibold text-white"
      >
        {t("Share on WhatsApp")}
      </a>

      {v2 && (isOwner || stages.some((s) => s.contractor_id === c.id)) && (
        <Stages contractorId={c.id} agreed={b.agreed} paid={b.paid} stages={stages.filter((s) => s.contractor_id === c.id)} canEdit={isOwner} />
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

const STAGE_TEMPLATES = ["Foundation", "Plinth / basement", "Ground floor slab", "First floor slab", "Second floor slab", "Brick work", "Plastering", "Flooring", "Final finishing"];

/** Payment stages agreed with a contractor, e.g. "30% at slab". Payments fill the stages in order. */
function Stages({ contractorId, agreed, paid, stages, canEdit }: { contractorId: string; agreed: number; paid: number; stages: ContractorStage[]; canEdit: boolean }) {
  const { project, reload, toast } = useStore();
  const { t } = useI18n();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const statuses = stageStatuses(stages, paid);
  const planned = stages.reduce((s, x) => s + Number(x.amount), 0);
  const used = new Set(stages.map((s) => s.name.toLowerCase()));

  /** Accepts "30%" of the agreed amount as well as a rupee figure. */
  const parsedAmount = (() => {
    const v = amount.trim();
    if (v.endsWith("%")) return Math.round((agreed * Number(v.slice(0, -1))) / 100);
    return Number(v) || 0;
  })();

  return (
    <>
      <SectionTitle>{t("Payment stages")}</SectionTitle>
      <Card className="p-0">
        {statuses.length === 0 && <p className="px-4 py-3 text-sm text-ink-soft">{t("Add the stages you agreed, e.g. ₹50,000 at plinth, 30% at slab. Payments are matched to stages in order.")}</p>}
        <ul className="divide-y divide-line">
          {statuses.map((s) => (
            <li key={s.stage.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{t(s.stage.name)}</p>
                <p className="text-xs text-ink-soft">
                  {s.status === "partial" ? t("{paid} of {amount} paid", { paid: formatINR(s.paidTowards), amount: formatINR(s.stage.amount) }) : formatINR(s.stage.amount)}
                </p>
              </div>
              <Badge tone={s.status === "paid" ? "green" : s.status === "partial" ? "amber" : "neutral"}>
                {t(s.status === "paid" ? "Paid" : s.status === "partial" ? "Part paid" : "Due")}
              </Badge>
              {canEdit && (
                <button
                  aria-label={t("Delete stage")}
                  className="rounded-lg p-2 text-ink-soft hover:bg-muted"
                  onClick={async () => {
                    if (!confirm(t("Delete this stage?"))) return;
                    await deleteStage(s.stage.id);
                    await reload();
                  }}
                >
                  <Icon name="trash" className="h-4 w-4" />
                </button>
              )}
            </li>
          ))}
        </ul>
        {stages.length > 0 && agreed > 0 && Math.round(planned) !== Math.round(agreed) && (
          <p className="border-t border-line px-4 py-2 text-xs text-amber-700 dark:text-amber-400">
            {t("Stages add up to {planned}; agreed is {agreed}.", { planned: formatINR(planned), agreed: formatINR(agreed) })}
          </p>
        )}
        {canEdit && (
          <form
            className="space-y-2 border-t border-line p-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!name.trim() || !(parsedAmount > 0)) return;
              setBusy(true);
              try {
                await saveStage(project.id, { contractor_id: contractorId, name: name.trim(), amount: parsedAmount, sort_order: stages.length + 1 });
                setName("");
                setAmount("");
                await reload();
              } catch (err) {
                toast((err as Error).message);
              }
              setBusy(false);
            }}
          >
            <div className="flex flex-wrap gap-1.5">
              {STAGE_TEMPLATES.filter((n) => !used.has(n.toLowerCase()))
                .slice(0, 6)
                .map((n) => (
                  <button key={n} type="button" onClick={() => setName(n)} className="rounded-full border border-line px-2.5 py-1 text-xs font-medium hover:bg-muted">
                    {t(n)}
                  </button>
                ))}
            </div>
            <div className="grid grid-cols-[1.4fr_1fr_auto] gap-2">
              <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Stage, e.g. Ground floor slab")} />
              <Input value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={t("₹ or %")} inputMode="decimal" />
              <Button type="submit" variant="secondary" disabled={busy || !name.trim() || !(parsedAmount > 0)}>
                {t("Add")}
              </Button>
            </div>
            {amount.trim().endsWith("%") && parsedAmount > 0 && <p className="text-xs text-ink-soft">= {formatINR(parsedAmount)}</p>}
          </form>
        )}
      </Card>
    </>
  );
}
