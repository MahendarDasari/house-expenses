"use client";
import { useMemo } from "react";
import { budgetStatus, byCategory, contractorBalance, live, spentInMonth } from "@/lib/totals";
import { formatINR } from "@/lib/format";
import { useStore } from "../store";
import { go } from "../router";
import { Badge, Card, Empty, Icon, Money, ProgressBar, SectionTitle } from "../ui";
import { EntryRow } from "./EntryRow";

export function Home() {
  const { project, expenses, categories, contractors, canWrite } = useStore();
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
    return { budget, month, cats, balances, recent };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project.total_budget, expenses, categories, contractors]);

  const maxCat = stats.cats[0]?.total ?? 1;
  const monthName = today.toLocaleDateString("en-IN", { month: "long" });

  return (
    <div className="pt-4">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <p className="text-[13px] text-ink-soft">House</p>
          <h1 className="text-xl font-bold">{project.name}</h1>
        </div>
        {canWrite && (
          <button
            onClick={() => go("/add", { voice: "1" })}
            className="flex items-center gap-1.5 rounded-full bg-brand/10 px-3.5 py-2 text-sm font-semibold text-brand-dark dark:text-brand-light"
          >
            <Icon name="mic" className="h-4 w-4" /> Speak an entry
          </button>
        )}
      </div>

      <Card className="bg-gradient-to-br from-surface to-muted">
        <p className="text-[13px] font-medium text-ink-soft">Total spent</p>
        <Money value={stats.budget.spent} className="block text-4xl font-bold tracking-tight" />
        {stats.budget.level !== "none" && stats.budget.ratio !== null ? (
          <div className="mt-3">
            <ProgressBar ratio={stats.budget.ratio} level={stats.budget.level} />
            <div className="mt-1.5 flex justify-between text-[13px] text-ink-soft">
              <span>
                {Math.round(stats.budget.ratio * 100)}% of {formatINR(stats.budget.budget)}
              </span>
              <span className={stats.budget.level === "over" ? "font-semibold text-red-600" : ""}>
                {stats.budget.remaining! >= 0 ? `${formatINR(stats.budget.remaining)} left` : `${formatINR(-stats.budget.remaining!)} over`}
              </span>
            </div>
          </div>
        ) : (
          <button onClick={() => go("/settings")} className="mt-2 text-[13px] font-medium text-brand">
            Set a budget to track progress →
          </button>
        )}
      </Card>

      <div className="mt-3 grid grid-cols-2 gap-3">
        <Card onClick={() => go("/entries", { month: "this" })}>
          <p className="text-[13px] text-ink-soft">Spent in {monthName}</p>
          <Money value={stats.month} className="text-xl font-bold" />
        </Card>
        <Card onClick={() => go("/contractors")}>
          <p className="text-[13px] text-ink-soft">Due to contractors</p>
          <Money value={stats.balances.reduce((s, b) => s + Math.max(0, b.balance), 0)} className="text-xl font-bold" />
        </Card>
      </div>

      <SectionTitle>By category</SectionTitle>
      {stats.cats.length === 0 ? (
        <Empty title="No entries yet">Tap + below to add the first expense, or tap Speak and say it.</Empty>
      ) : (
        <Card className="space-y-3">
          {stats.cats.map((c) => (
            <button key={c.category.id} onClick={() => go("/entries", { category: c.category.id })} className="block w-full text-left">
              <div className="flex items-baseline justify-between text-[15px]">
                <span className="font-medium">{c.category.name}</span>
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
          <SectionTitle action={<button onClick={() => go("/contractors")} className="text-sm font-medium text-brand">All</button>}>
            Contractor balances
          </SectionTitle>
          <div className="space-y-2">
            {stats.balances.slice(0, 5).map((b) => (
              <Card key={b.contractor.id} onClick={() => go(`/contractor/${b.contractor.id}`)} className="flex items-center justify-between">
                <div className="min-w-0">
                  <p className="truncate font-semibold">{b.contractor.name}</p>
                  <p className="text-[13px] text-ink-soft">
                    Paid {formatINR(b.paid)} of {formatINR(b.agreed)}
                  </p>
                </div>
                <div className="text-right">
                  {b.overPaid ? <Badge tone="red">Over by {formatINR(-b.balance)}</Badge> : <Money value={b.balance} className="font-bold" />}
                  {!b.overPaid && <p className="text-[11px] text-ink-soft">due</p>}
                </div>
              </Card>
            ))}
          </div>
        </>
      )}

      {stats.recent.length > 0 && (
        <>
          <SectionTitle action={<button onClick={() => go("/entries")} className="text-sm font-medium text-brand">See all</button>}>
            Latest entries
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
