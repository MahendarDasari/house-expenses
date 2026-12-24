"use client";
import { useMemo, type ReactNode } from "react";
import { bookOrder, bookPage, pageTotals, type BookRow, type PageTotal } from "@/lib/book";
import { downloadXlsx } from "@/lib/export";
import { useI18n } from "@/lib/i18n";
import { contractorBalance } from "@/lib/totals";
import { PAYMENT_MODE_LABEL } from "@/lib/types";
import { useStore } from "../store";
import { go } from "../router";
import { Button, cx, Empty, Header, Icon, Money, SectionTitle } from "../ui";

const num = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 });
const qtyFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 3 });
/** 06/12/24, as dates are written in the book. */
const shortDate = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(2, 4)}`;

/** Switches between the filterable list and the book pages of the same entries. */
export function EntriesTabs({ active }: { active: "list" | "book" }) {
  const { t } = useI18n();
  return (
    <div className="mb-3 grid grid-cols-2 rounded-xl bg-muted p-1 text-sm font-semibold">
      {(
        [
          ["list", "/entries", t("List")],
          ["book", "/book", t("Book")],
        ] as const
      ).map(([k, path, label]) => (
        <button
          key={k}
          onClick={() => go(path)}
          aria-current={k === active ? "page" : undefined}
          className={cx("rounded-lg py-2", k === active ? "bg-surface text-ink shadow-sm" : "text-ink-soft")}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

/** The index at the front of the book: every page with its total. */
export function BookIndex() {
  const { expenses, categories, contractors, shops } = useStore();
  const { t } = useI18n();
  const pages = useMemo(() => {
    const ordered = bookOrder(expenses);
    return {
      count: ordered.length,
      total: ordered.reduce((s, e) => s + Number(e.amount), 0),
      categories: pageTotals(ordered, (e) => e.category_id),
      contractors: pageTotals(ordered, (e) => e.contractor_id),
      shops: pageTotals(ordered, (e) => e.shop_id),
    };
  }, [expenses]);

  const section = (title: string, kind: string, list: PageTotal[], name: (id: string) => string | undefined) =>
    list.length > 0 && (
      <>
        <SectionTitle>{title}</SectionTitle>
        <div className="overflow-hidden rounded-2xl border border-line bg-surface">
          {list.map((p) => (
            <IndexRow key={p.id} label={name(p.id) ?? "—"} count={p.count} total={p.total} onClick={() => go(`/book/${kind}/${p.id}`)} />
          ))}
        </div>
      </>
    );

  return (
    <div>
      <Header title={t("Entries")} />
      <EntriesTabs active="book" />
      {pages.count === 0 ? (
        <Empty title={t("No entries yet")}>{t("Add an entry once. It then shows on every page it belongs to.")}</Empty>
      ) : (
        <>
          <p className="mb-3 text-sm text-ink-soft">{t("Add an entry once. It then shows on every page it belongs to.")}</p>
          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            <IndexRow strong label={t("General account")} count={pages.count} total={pages.total} onClick={() => go("/book/general")} />
          </div>
          {section(t("Contractors"), "contractor", pages.contractors, (id) => contractors.find((c) => c.id === id)?.name)}
          {section(t("Trades and materials"), "category", pages.categories, (id) => {
            const c = categories.find((x) => x.id === id);
            return c && t(c.name);
          })}
          {section(t("Shops"), "shop", pages.shops, (id) => shops.find((s) => s.id === id)?.name)}
        </>
      )}
    </div>
  );
}

function IndexRow({ label, count, total, strong, onClick }: { label: string; count: number; total: number; strong?: boolean; onClick: () => void }) {
  const { t } = useI18n();
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-b-0 hover:bg-muted">
      <span className="min-w-0 flex-1">
        <span className={cx("block truncate", strong ? "text-[17px] font-bold" : "font-semibold")}>{label}</span>
        <span className="text-[13px] text-ink-soft">{count === 1 ? t("1 entry") : t("{n} entries", { n: count })}</span>
      </span>
      <Money value={total} className="shrink-0 font-bold" />
    </button>
  );
}

/** One page: /book/general, /book/category/<id>, /book/contractor/<id> or /book/shop/<id>. */
export function BookPage({ kind, id }: { kind: string; id: string }) {
  const { expenses, categories, contractors, shops, canWrite } = useStore();
  const { t } = useI18n();
  const general = kind === "general";
  const contractor = kind === "contractor" ? contractors.find((c) => c.id === id) : undefined;
  const category = kind === "category" ? categories.find((c) => c.id === id) : undefined;
  const shop = kind === "shop" ? shops.find((s) => s.id === id) : undefined;
  const title = general ? t("General account") : (contractor?.name ?? shop?.name ?? (category && t(category.name)));

  const rows = useMemo(
    () =>
      bookPage(bookOrder(expenses), (e) =>
        kind === "general" ? true : kind === "contractor" ? e.contractor_id === id : kind === "category" ? e.category_id === id : kind === "shop" && e.shop_id === id,
      ),
    [expenses, kind, id],
  );

  if (!title) {
    return (
      <div>
        <Header title={t("Book")} onBack={() => go("/book")} />
        <p className="text-ink-soft">{t("Not found.")}</p>
      </div>
    );
  }

  /** What the entry was for: who was paid, then the note. The page's own name is left out, as in the book. */
  const details = ({ e }: BookRow) => {
    const who = e.contractor_id ? contractors.find((c) => c.id === e.contractor_id)?.name : (shops.find((s) => s.id === e.shop_id)?.name ?? e.paid_to);
    const cat = categories.find((c) => c.id === e.category_id)?.name;
    const parts = [general && cat ? t(cat) : null, who && who !== title ? who : null, e.note].filter(Boolean);
    return parts.length ? parts.join(" · ") : cat ? t(cat) : "—";
  };
  const quantity = ({ e }: BookRow) => (e.quantity ? [`${qtyFmt.format(Number(e.quantity))} ${e.unit ?? ""}`.trim(), e.rate ? `₹${num.format(Number(e.rate))}` : null].filter(Boolean).join(" × ") : null);
  const mode = ({ e }: BookRow) => (e.on_credit ? t("Credit") : e.payment_mode ? t(PAYMENT_MODE_LABEL[e.payment_mode]) : null);

  const total = rows[rows.length - 1]?.running ?? 0;
  const balance = contractor && contractorBalance(contractor, expenses);

  function exportPage() {
    const headers = ["No.", ...(general ? [] : ["General no."]), "Date", "Details", "Quantity", "Unit", "Rate (INR)", "Amount (INR)", "Total (INR)", "Payment mode"];
    const data = rows.map((r) => [
      r.no,
      ...(general ? [] : [r.generalNo]),
      r.e.expense_date,
      details(r),
      r.e.quantity ?? null,
      r.e.unit ?? "",
      r.e.rate ?? null,
      Number(r.e.amount),
      r.running,
      mode(r) ?? "",
    ]);
    void downloadXlsx(`book-${general ? "general" : String(title).toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, "-")}.xlsx`, headers, data);
  }

  return (
    <div>
      <Header
        title={title}
        onBack={() => go("/book")}
        action={
          rows.length > 0 && (
            <Button variant="ghost" className="px-2" onClick={exportPage} aria-label={t("Export to Excel")}>
              <Icon name="download" /> <span className="text-sm">Excel</span>
            </Button>
          )
        }
      />

      <div className="flex items-baseline justify-between rounded-2xl bg-ink px-4 py-3 text-page">
        <span className="text-sm opacity-80">{rows.length === 1 ? t("1 entry") : t("{n} entries", { n: rows.length })}</span>
        <Money value={total} className="text-xl font-bold" />
      </div>
      {balance && balance.agreed > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <Figure label={t("Agreed")} value={balance.agreed} />
          <Figure label={t("Paid")} value={balance.paid} />
          <Figure label={t(balance.overPaid ? "Paid above agreed" : "Balance due")} value={Math.abs(balance.balance)} />
        </div>
      )}
      <div className="my-3 flex flex-wrap gap-2">
        {canWrite && !general && (!contractor || contractor.is_active) && (
          <Button variant="secondary" onClick={() => go("/add", { [kind]: id })}>
            <Icon name="plus" className="h-4 w-4" /> {t("Add entry")}
          </Button>
        )}
        {rows.length > 15 && (
          <Button variant="secondary" onClick={() => window.scrollTo({ top: document.body.scrollHeight })}>
            <Icon name="down" className="h-4 w-4" /> {t("Go to latest")}
          </Button>
        )}
      </div>

      {rows.length === 0 ? (
        <Empty title={t("No entries yet")} />
      ) : (
        <div className="-mx-3 rounded-2xl border border-line bg-surface sm:mx-0">
          <table className="w-full table-fixed border-collapse text-[12px] sm:text-sm">
            <colgroup>
              <col className="w-8 sm:w-12" />
              <col className="w-[62px] sm:w-20" />
              <col />
              <col className="w-[66px] sm:w-28" />
              <col className="w-[88px] sm:w-32" />
            </colgroup>
            <thead>
              <tr className="text-left text-ink-soft">
                <Th>{t("No.")}</Th>
                <Th>{t("Date")}</Th>
                <Th>{t("Details")}</Th>
                <Th right>{t("Amount")}</Th>
                <Th right>{t("Total")}</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const sub = [
                  quantity(r),
                  !general && r.runningQty !== null && r.runningQty !== Number(r.e.quantity) ? t("{qty} so far", { qty: `${qtyFmt.format(r.runningQty)} ${r.e.unit}` }) : null,
                  mode(r),
                  general ? null : t("General no. {n}", { n: r.generalNo }),
                ].filter(Boolean);
                return (
                  <tr key={r.e.id} onClick={() => go(`/entry/${r.e.id}`)} className="cursor-pointer border-t border-line align-top hover:bg-muted">
                    <Td className="text-ink-soft">{r.no}</Td>
                    <Td className="whitespace-nowrap">{shortDate(r.e.expense_date)}</Td>
                    <Td>
                      <a href={`#/entry/${r.e.id}`} onClick={(ev) => ev.stopPropagation()} className="block break-words font-medium">
                        {details(r)}
                      </a>
                      {sub.length > 0 && <span className="block text-[11px] text-ink-soft sm:text-xs">{sub.join(" · ")}</span>}
                    </Td>
                    <Td className="text-right font-semibold">{num.format(Number(r.e.amount))}</Td>
                    <Td className="text-right text-ink-soft">{num.format(r.running)}</Td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-line bg-surface px-1 py-2">
      <p className="text-[11px] text-ink-soft">{label}</p>
      <Money value={value} className="text-[15px] font-bold" />
    </div>
  );
}

/** Column titles stay in view below the page header while scrolling. */
function Th({ children, right }: { children: ReactNode; right?: boolean }) {
  return <th className={cx("sticky top-14 z-10 bg-muted px-1 py-2 font-semibold first:rounded-tl-2xl first:pl-2.5 last:rounded-tr-2xl last:pr-2.5", right && "text-right")}>{children}</th>;
}

function Td({ children, className }: { children: ReactNode; className?: string }) {
  return <td className={cx("px-1 py-2 tabular-nums first:pl-2.5 last:pr-2.5", className)}>{children}</td>;
}
