"use client";
import { useMemo } from "react";
import { budgetStatus, byCategory, contractorBalance, live, materialRates, shopBalance, spentInMonth } from "@/lib/totals";
import { formatINR } from "@/lib/format";
import { useStore } from "../store";
import { go } from "../router";
import { Badge, Card, Empty, Icon, Money, ProgressBar, SectionTitle } from "../ui";
import { EntryRow } from "./EntryRow";
import { useI18n } from "@/lib/i18n";

export function Home() {
  const { project, expenses, categories, contractors, canWrite, projects, switchProject, shops, shopPayments, v2 } = useStore();
  const { t, locale } = useI18n();
  const today = new Date();

  const stats = useMemo(() => {
    const budget = budgetStatus(project.total_budget, expenses);
    const month = spentInMonth(expenses, today);
    const cats = byCategory(expenses, categories);
    const balances = contractors
      .filter((c) => c.is_active)
      .map((c) => contractorBalance(c, expenses))
      .filter((b) => b.agreed > 0 || b.paid > 0)
      .sort((a, b) => b.balance - a.balance);
    const recent = live(expenses).slice(0, 5);
    const shopDue = shops.reduce((s, sh) => s + Math.max(0, shopBalance(sh, expenses, shopPayments).due), 0);
    const rateCount = materialRates(expenses).length;
    return { budget, month, cats, balances, recent, shopDue, rateCount };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.total_budget, expenses, categories, contractors, shops, shopPayments]);

  const maxCat = stats.cats[0]?.total ?? 1;
  const monthName = today.toLocaleDateString(locale, { month: "long" });

  return (
    <div className="pt-4">
      <div className="mb-4 flex items-center justify-between">
        <div className="min-w-0">
          <p className="text-[13px] text-ink-soft">{t("House")}</p>
          {projects.length > 1 ? (
            <label className="relative inline-flex max-w-full items-center">
              <select
                aria-label={t("Switch house")}
                value={project.id}
                onChange={(e) => switchProject(e.target.value)}
                className="max-w-full appearance-none truncate rounded-lg bg-transparent py-0.5 pr-7 text-xl font-bold text-ink outline-none focus:ring-2 focus:ring-brand/30"
              >
                {projects.map((p) => (
                  <option key={p.project.id} value={p.project.id}>
                    {p.project.id === project.id ? project.name : p.project.name}
                  </option>
                ))}
              </select>
              <Icon name="down" className="pointer-events-none absolute right-1 h-5 w-5 text-ink-soft" />
            </label>
          ) : (
            <h1 className="truncate text-xl font-bold">{project.name}</h1>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {canWrite && (
            <button
              onClick={() => go("/add", { voice: "1" })}
              className="flex items-center gap-1.5 rounded-full bg-brand/10 px-3.5 py-2 text-sm font-semibold text-brand-dark dark:text-brand-light"
            >
              <Icon name="mic" className="h-4 w-4" /> {t("Speak an entry")}
            </button>
          )}
          <button onClick={() => go("/settings")} aria-label={t("Settings")} className="-mr-2 rounded-full p-2.5 text-ink-soft hover:bg-muted">
            <Icon name="settings" className="h-6 w-6" />
          </button>
        </div>
      </div>

      <Card className="bg-gradient-to-br from-surface to-muted">
        <p className="text-[13px] font-medium text-ink-soft">{t("Total spent")}</p>
        <Money value={stats.budget.spent} className="block text-4xl font-bold tracking-tight" />
        {stats.budget.level !== "none" && stats.budget.ratio !== null ? (
          <div className="mt-3">
            <ProgressBar ratio={stats.budget.ratio} level={stats.budget.level} />
            <div className="mt-1.5 flex justify-between text-[13px] text-ink-soft">
              <span>{t("{pct}% of {budget}", { pct: Math.round(stats.budget.ratio * 100), budget: formatINR(stats.budget.budget) })}</span>
              <span className={stats.budget.level === "over" ? "font-semibold text-red-600" : ""}>
                {stats.budget.remaining! >= 0 ? t("{amount} left", { amount: formatINR(stats.budget.remaining) }) : t("{amount} over", { amount: formatINR(-stats.budget.remaining!) })}
              </span>
            </div>
          </div>
        ) : (
          <button onClick={() => go("/settings")} className="mt-2 text-[13px] font-medium text-brand">
            {t("Set a budget to track progress →")}
          </button>
        )}
      </Card>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Card onClick={() => go("/entries", { month: "this" })}>
          <p className="text-[13px] text-ink-soft">{t("Spent in {month}", { month: monthName })}</p>
          <Money value={stats.month} className="text-xl font-bold" />
        </Card>
        <Card onClick={() => go("/contractors")}>
          <p className="text-[13px] text-ink-soft">{t("Due to contractors")}</p>
          <Money value={stats.balances.reduce((s, b) => s + Math.max(0, b.balance), 0)} className="text-xl font-bold" />
        </Card>
        {v2 && shops.length > 0 && (
          <Card onClick={() => go("/contractors", { tab: "shops" })}>
            <p className="text-[13px] text-ink-soft">{t("Owed to shops")}</p>
            <Money value={stats.shopDue} className="text-xl font-bold" />
          </Card>
        )}
        {v2 && stats.rateCount > 0 && (
          <Card onClick={() => go("/rates")}>
            <p className="text-[13px] text-ink-soft">{t("Material rates")}</p>
            <p className="text-xl font-bold text-brand">{t("Compare →")}</p>
          </Card>
        )}
      </div>

      <SectionTitle action={<button onClick={() => go("/dashboard")} className="text-sm font-medium text-brand">{t("Dashboard")}</button>}>{t("By category")}</SectionTitle>
      {stats.cats.length === 0 ? (
        <Empty title={t("No entries yet")}>{t("Tap + below to add the first expense, or tap Speak and say it.")}</Empty>
      ) : (
        <Card className="space-y-3">
          {stats.cats.map((c) => (
            <button key={c.category.id} onClick={() => go("/entries", { category: c.category.id })} className="block w-full text-left">
              <div className="flex items-baseline justify-between text-[15px]">
                <span className="font-medium">{t(c.category.name)}</span>
                <Money value={c.total} className="font-semibold" />
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-brand/70" style={{ width: `${(c.total / maxCat) * 100}%` }} />
              </div>
            </button>
          ))}
        </Card>
      )}

      {stats.balances.length > 0 && (
        <>
          <SectionTitle action={<button onClick={() => go("/contractors")} className="text-sm font-medium text-brand">{t("All")}</button>}>
            {t("Contractor balances")}
          </SectionTitle>
          <div className="space-y-2">
            {stats.balances.slice(0, 5).map((b) => (
              <Card key={b.contractor.id} onClick={() => go(`/contractor/${b.contractor.id}`)} className="flex items-center justify-between">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{b.contractor.name}</p>
                  <p className="text-[13px] text-ink-soft">{t("Paid {paid} of {agreed}", { paid: formatINR(b.paid), agreed: formatINR(b.agreed) })}</p>
                </div>
                <div className="text-right">
                  {b.overPaid ? <Badge tone="red">{t("Over by {amount}", { amount: formatINR(-b.balance) })}</Badge> : <Money value={b.balance} className="font-bold" />}
                  {!b.overPaid && <p className="text-[11px] text-ink-soft">{t("due")}</p>}
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {stats.recent.length > 0 && (
        <>
          <SectionTitle action={<button onClick={() => go("/entries")} className="text-sm font-medium text-brand">{t("See all")}</button>}>
            {t("Latest entries")}
          </SectionTitle>
          <div className="overflow-hidden rounded-2xl border border-line bg-surface">
            {stats.recent.map((e) => (
              <EntryRow key={e.id} e={e} showDate />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
