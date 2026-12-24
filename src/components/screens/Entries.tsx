"use client";
import { useEffect, useMemo, useState } from "react";
import { attachmentCounts } from "@/lib/data";
import { formatDateLong } from "@/lib/format";
import { live, monthKey, sum } from "@/lib/totals";
import { downloadCsv, downloadXlsx, EXPENSE_HEADERS, expenseRows } from "@/lib/export";
import { ENTRY_TYPE_LABEL, PAYMENT_MODE_LABEL, type EntryType, type PaymentMode } from "@/lib/types";
import { useStore } from "../store";
import { Button, cx, Empty, Field, Header, Icon, Input, Money, Select } from "../ui";
import { EntriesTabs } from "./Book";
import { EntryRow } from "./EntryRow";
import { useI18n } from "@/lib/i18n";

interface Filters {
  from: string;
  to: string;
  category: string;
  contractor: string;
  type: EntryType | "";
  mode: PaymentMode | "";
  paidBy: string;
  q: string;
}

export function Entries({ params }: { params: URLSearchParams }) {
  const { project, expenses, categories, contractors, profiles, members, user, shops } = useStore();
  const { t, locale } = useI18n();

  const initial = useMemo<Filters>(() => {
    const f: Filters = { from: "", to: "", category: params.get("category") ?? "", contractor: params.get("contractor") ?? "", type: "", mode: "", paidBy: "", q: "" };
    if (params.get("month") === "this") {
      const k = monthKey(new Date());
      f.from = `${k}-01`;
    } else if (/^\d{4}-\d{2}$/.test(params.get("month") ?? "")) {
      const [y, m] = params.get("month")!.split("-").map(Number);
      f.from = `${params.get("month")}-01`;
      f.to = `${params.get("month")}-${new Date(y, m, 0).getDate()}`;
    }
    return f;
  }, [params]);

  const [f, setF] = useState<Filters>(initial);
  const [showFilters, setShowFilters] = useState(false);
  const [counts, setCounts] = useState<Map<string, number>>(new Map());
  const set = <K extends keyof Filters>(k: K, v: Filters[K]) => setF((p) => ({ ...p, [k]: v }));

  useEffect(() => {
    void attachmentCounts(project.id).then(setCounts).catch(() => undefined);
  }, [project.id, expenses]);

  const filtered = useMemo(() => {
    const q = f.q.trim().toLowerCase();
    return live(expenses).filter(
      (e) =>
        (!f.from || e.expense_date >= f.from) &&
        (!f.to || e.expense_date <= f.to) &&
        (!f.category || e.category_id === f.category) &&
        (!f.contractor || e.contractor_id === f.contractor) &&
        (!f.type || e.entry_type === f.type) &&
        (!f.mode || e.payment_mode === f.mode) &&
        (!f.paidBy || e.paid_by_user_id === f.paidBy) &&
        (!q ||
          (e.note ?? "").toLowerCase().includes(q) ||
          (e.paid_to ?? "").toLowerCase().includes(q) ||
          (contractors.find((c) => c.id === e.contractor_id)?.name ?? "").toLowerCase().includes(q)),
    );
  }, [expenses, contractors, f]);

  const groups = useMemo(() => {
    const m = new Map<string, typeof filtered>();
    for (const e of filtered) {
      const g = m.get(e.expense_date) ?? [];
      g.push(e);
      m.set(e.expense_date, g);
    }
    return Array.from(m.entries());
  }, [filtered]);

  const activeCount = [f.from, f.to, f.category, f.contractor, f.type, f.mode, f.paidBy].filter(Boolean).length;
  const total = sum(filtered);
  const people = members.filter((m) => m.user_id).map((m) => ({ id: m.user_id!, name: profiles.find((p) => p.id === m.user_id)?.display_name ?? m.invited_email ?? "" }));

  function exportAs(kind: "csv" | "xlsx") {
    const rows = expenseRows(filtered, { categories, contractors, profiles, shops });
    const name = `house-expenses-${new Date().toISOString().slice(0, 10)}.${kind}`;
    if (kind === "csv") downloadCsv(name, EXPENSE_HEADERS, rows);
    else void downloadXlsx(name, EXPENSE_HEADERS, rows);
  }

  return (
    <div>
      <Header
        title={t("Entries")}
        action={
          <div className="flex gap-1">
            <Button variant="ghost" className="px-2" onClick={() => exportAs("xlsx")} aria-label={t("Export to Excel")}>
              <Icon name="download" /> <span className="text-sm">Excel</span>
            </Button>
            <Button variant="ghost" className="px-2" onClick={() => exportAs("csv")} aria-label={t("Export to CSV")}>
              <span className="text-sm">CSV</span>
            </Button>
          </div>
        }
      />

      <EntriesTabs active="list" />
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-faint" />
          <Input value={f.q} onChange={(e) => set("q", e.target.value)} placeholder={t("Search note, shop, contractor")} className="pl-9" />
        </div>
        <Button variant={activeCount ? "primary" : "secondary"} onClick={() => setShowFilters((s) => !s)} aria-expanded={showFilters}>
          <Icon name="filter" className="h-4 w-4" />
          {activeCount ? activeCount : ""}
        </Button>
      </div>

      {showFilters && (
        <div className="mt-3 grid grid-cols-2 gap-3 rounded-2xl border border-line bg-surface p-3">
          <Field label={t("From")}>
            <Input type="date" value={f.from} onChange={(e) => set("from", e.target.value)} />
          </Field>
          <Field label={t("To")}>
            <Input type="date" value={f.to} onChange={(e) => set("to", e.target.value)} />
          </Field>
          <Field label={t("Category")}>
            <Select value={f.category} onChange={(e) => set("category", e.target.value)}>
              <option value="">{t("All")}</option>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.name)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("Contractor")}>
            <Select value={f.contractor} onChange={(e) => set("contractor", e.target.value)}>
              <option value="">{t("All")}</option>
              {contractors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("Type")}>
            <Select value={f.type} onChange={(e) => set("type", e.target.value as EntryType | "")}>
              <option value="">{t("All")}</option>
              {(Object.keys(ENTRY_TYPE_LABEL) as EntryType[]).map((et) => (
                <option key={et} value={et}>
                  {t(ENTRY_TYPE_LABEL[et])}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("Payment mode")}>
            <Select value={f.mode} onChange={(e) => set("mode", e.target.value as PaymentMode | "")}>
              <option value="">{t("All")}</option>
              {(Object.keys(PAYMENT_MODE_LABEL) as PaymentMode[]).map((m) => (
                <option key={m} value={m}>
                  {t(PAYMENT_MODE_LABEL[m])}
                </option>
              ))}
            </Select>
          </Field>
          {people.length > 1 && (
            <Field label={t("Money given by")}>
              <Select value={f.paidBy} onChange={(e) => set("paidBy", e.target.value)}>
                <option value="">{t("Anyone")}</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.id === user.id ? t("You") : p.name}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <div className="col-span-2 flex justify-end">
            <Button variant="ghost" onClick={() => setF({ from: "", to: "", category: "", contractor: "", type: "", mode: "", paidBy: "", q: f.q })}>
              {t("Clear filters")}
            </Button>
          </div>
        </div>
      )}

      <div className={cx("mt-3 flex items-baseline justify-between rounded-2xl bg-ink px-4 py-3 text-page")}>
        <span className="text-sm opacity-80">
          {filtered.length === 1 ? t("1 entry") : t("{n} entries", { n: filtered.length })}
          {activeCount || f.q ? t(" (filtered)") : ""}
        </span>
        <Money value={total} className="text-xl font-bold" />
      </div>

      <div className="mt-3 space-y-4">
        {groups.length === 0 && <Empty title={t("Nothing here")}>{t("No entries match. Try clearing the filters.")}</Empty>}
        {groups.map(([date, rows]) => (
          <section key={date}>
            <div className="mb-1 flex justify-between px-1 text-[13px] font-semibold text-ink-soft">
              <span>{formatDateLong(date, locale)}</span>
              <Money value={sum(rows)} />
            </div>
            <div className="overflow-hidden rounded-2xl border border-line bg-surface">
              {rows.map((e) => (
                <EntryRow key={e.id} e={e} attachments={counts.get(e.id) ?? 0} />
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
