"use client";
import { useState } from "react";
import { deleteShopPayment, saveShopPayment } from "@/lib/data";
import { shopBalance } from "@/lib/totals";
import { formatDate, formatINR } from "@/lib/format";
import { shopStatement, whatsappUrl } from "@/lib/share";
import { toIsoDate } from "@/lib/voice-parse";
import { PAYMENT_MODE_LABEL, type PaymentMode } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { useStore } from "../store";
import { back, go } from "../router";
import { Badge, Button, Card, Chip, Empty, Field, Header, Icon, Input, Money, SectionTitle, TotalLine } from "../ui";
import { ShopForm } from "./ShopForm";

export function ShopDetail({ id }: { id: string }) {
  const { project, shops, expenses, shopPayments, canWrite, isOwner, user, reload, toast, nameOf } = useStore();
  const { t, locale } = useI18n();
  const [editing, setEditing] = useState(false);
  const [paying, setPaying] = useState(false);
  const shop = shops.find((s) => s.id === id);

  if (!shop) {
    return (
      <div>
        <Header title={t("Shop")} onBack={() => back("/contractors")} />
        <p className="text-ink-soft">{t("Not found.")}</p>
      </div>
    );
  }
  if (editing) return <ShopForm existing={shop} onDone={() => setEditing(false)} />;

  const b = shopBalance(shop, expenses, shopPayments);

  return (
    <div>
      <Header
        title={shop.name}
        onBack={() => back("/contractors?tab=shops")}
        action={
          canWrite && (
            <Button variant="ghost" className="px-2" onClick={() => setEditing(true)} aria-label={t("Edit shop")}>
              <Icon name="edit" />
            </Button>
          )
        }
      />
      {shop.phone && (
        <a href={`tel:${shop.phone}`} className="mb-3 inline-flex items-center gap-1 text-sm font-medium text-brand">
          <Icon name="phone" className="h-4 w-4" /> {shop.phone}
        </a>
      )}

      <Card>
        <p className="text-[13px] text-ink-soft">{t("Still to pay")}</p>
        <Money value={b.due} className={`block text-4xl font-bold ${b.due < 0 ? "text-emerald-700" : ""}`} />
        <div className="mt-3 divide-y divide-line">
          {shop.opening_due > 0 && <TotalLine label={t("Owed before the app")} value={shop.opening_due} />}
          <TotalLine label={t("Bought on credit")} value={b.billed - Number(shop.opening_due || 0)} />
          <TotalLine label={t("Paid to shop")} value={b.paid} tone="green" />
        </div>
      </Card>

      <div className="mt-3 grid grid-cols-2 gap-2">
        {canWrite && (
          <Button onClick={() => setPaying((p) => !p)}>
            <Icon name="plus" /> {t("Record payment")}
          </Button>
        )}
        {canWrite && (
          <Button variant="secondary" onClick={() => go("/add", { shop: shop.id, credit: "1" })}>
            {t("Add credit bill")}
          </Button>
        )}
        <a
          href={whatsappUrl(shopStatement(b, project.name, t), shop.phone)}
          target="_blank"
          rel="noreferrer"
          className="col-span-2 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 text-[15px] font-semibold text-white"
        >
          {t("Share on WhatsApp")}
        </a>
      </div>

      {paying && <PaymentForm shopId={shop.id} due={b.due} onDone={() => setPaying(false)} />}

      <SectionTitle>{t("Credit bills")}</SectionTitle>
      {b.creditBills.length === 0 ? (
        <Empty title={t("No credit bills")} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          {b.creditBills.map((e) => (
            <button key={e.id} onClick={() => go(`/entry/${e.id}`)} className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-b-0 hover:bg-muted">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{formatDate(e.expense_date, locale)}</p>
                <p className="truncate text-[13px] text-ink-soft">
                  {[e.quantity ? `${e.quantity} ${e.unit ?? ""} × ${formatINR(e.rate ?? 0)}` : null, e.note].filter(Boolean).join(" · ")}
                </p>
              </div>
              <Money value={e.amount} className="text-[17px] font-bold" />
            </button>
          ))}
        </div>
      )}

      <SectionTitle>{t("Payments")}</SectionTitle>
      {b.payments.length === 0 ? (
        <Empty title={t("No payments yet")} />
      ) : (
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          {b.payments.map((p) => (
            <div key={p.id} className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{formatDate(p.payment_date, locale)}</p>
                <p className="truncate text-[13px] text-ink-soft">
                  {[p.payment_mode ? t(PAYMENT_MODE_LABEL[p.payment_mode]) : null, p.paid_by_user_id ? t("by {name}", { name: t(nameOf(p.paid_by_user_id)) }) : null, p.note]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </div>
              <Money value={p.amount} className="text-[17px] font-bold text-emerald-700 dark:text-emerald-400" />
              {(isOwner || p.created_by === user.id) && (
                <button
                  aria-label={t("Delete payment")}
                  className="rounded-lg p-2 text-ink-soft hover:bg-muted"
                  onClick={async () => {
                    if (!confirm(t("Delete this payment?"))) return;
                    await deleteShopPayment(p.id);
                    await reload();
                    toast(t("Payment deleted"));
                  }}
                >
                  <Icon name="trash" className="h-4 w-4" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {b.cashPurchases.length > 0 && (
        <>
          <SectionTitle>{t("Paid on the spot")}</SectionTitle>
          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            {b.cashPurchases.map((e) => (
              <button key={e.id} onClick={() => go(`/entry/${e.id}`)} className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-b-0 hover:bg-muted">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{formatDate(e.expense_date, locale)}</p>
                  <p className="truncate text-[13px] text-ink-soft">{e.quantity ? `${e.quantity} ${e.unit ?? ""} × ${formatINR(e.rate ?? 0)}` : (e.note ?? "")}</p>
                </div>
                <Badge>{e.payment_mode ? t(PAYMENT_MODE_LABEL[e.payment_mode]) : "—"}</Badge>
                <Money value={e.amount} className="text-[17px] font-bold" />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function PaymentForm({ shopId, due, onDone }: { shopId: string; due: number; onDone: () => void }) {
  const { project, user, reload, toast } = useStore();
  const { t } = useI18n();
  const [amount, setAmount] = useState(due > 0 ? String(due) : "");
  const [date, setDate] = useState(toIsoDate(new Date()));
  const [mode, setMode] = useState<PaymentMode | "">("upi");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Card className="mt-3 space-y-3">
      <Field label={t("Amount (₹)")}>
        <Input type="number" inputMode="decimal" min={0} value={amount} onChange={(e) => setAmount(e.target.value)} className="text-2xl font-bold" />
      </Field>
      <Field label={t("Date")}>
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
      </Field>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(PAYMENT_MODE_LABEL) as PaymentMode[]).map((m) => (
          <Chip key={m} active={mode === m} onClick={() => setMode(m)}>
            {t(PAYMENT_MODE_LABEL[m])}
          </Chip>
        ))}
      </div>
      <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("Note")} />
      <Button
        className="w-full"
        disabled={busy || !(Number(amount) > 0)}
        onClick={async () => {
          setBusy(true);
          try {
            await saveShopPayment(project.id, {
              shop_id: shopId,
              payment_date: date,
              amount: Math.round(Number(amount) * 100) / 100,
              payment_mode: mode || null,
              paid_by_user_id: user.id,
              note: note.trim() || null,
            });
            await reload();
            toast(t("Payment saved"));
            onDone();
          } catch (e) {
            toast((e as Error).message);
            setBusy(false);
          }
        }}
      >
        {busy ? t("Saving…") : t("Save payment of {amount}", { amount: formatINR(Number(amount) || 0) })}
      </Button>
    </Card>
  );
}
