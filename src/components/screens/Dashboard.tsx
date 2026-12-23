"use client";
import { useMemo, useState, type ReactNode } from "react";
import {
  averagePerMonth,
  cashForecast,
  daysBetween,
  likelyFinalCost,
  materialNeeds,
  monthlySpend,
  phaseStats,
  rateRise,
  spendByKind,
  spendByPerson,
  stillNeeded,
  stillToPay,
  stockLevels,
  trimEmptyEnd,
  type ForecastMonth,
  type PhaseStat,
  type StockLevel,
} from "@/lib/analytics";
import { saveStockCount, setPhaseDone } from "@/lib/data";
import { formatDate, formatINR, formatINRShort } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { budgetStatus, byCategory, contractorBalance, live, materialRates, monthKey, sum } from "@/lib/totals";
import { toIsoDate } from "@/lib/voice-parse";
import { useStore } from "../store";
import { go } from "../router";
import { Badge, Button, Card, cx, Empty, Header, Icon, Input, ProgressBar, Select } from "../ui";
import { DashboardUpdateNotice } from "./DashboardUpdateNotice";

const qtyFmt = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 });

function useMonthName() {
  const { locale } = useI18n();
  return (key: string, style: "short" | "long" = "long") => {
    const [y, m] = key.split("-").map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(locale, style === "long" ? { month: "long", year: "numeric" } : { month: "short" });
  };
}

export function Dashboard() {
  const store = useStore();
  const { project, expenses, categories, contractors, shops, shopPayments, phases, stockCounts, v3, isOwner } = store;
  const { t } = useI18n();
  const today = toIsoDate(new Date());

  const d = useMemo(() => {
    const months = monthlySpend(expenses, today);
    const stats = v3 && phases.length ? phaseStats(phases, expenses, project.start_date ?? months[0]?.key.concat("-01") ?? today, project.total_budget, today) : [];
    // Once every phase is finished, the graph covers the building work instead of running on to today.
    const finished = stats.length > 0 && stats.every((s) => s.status === "done");
    const chartMonths = finished ? trimEmptyEnd(months) : months;
    return {
      months,
      finished,
      chartMonths,
      budget: budgetStatus(project.total_budget, expenses),
      average: finished && chartMonths.length ? Math.round(chartMonths.reduce((s, m) => s + m.total, 0) / chartMonths.length) : averagePerMonth(months),
      owed: stillToPay(contractors, expenses, shops, shopPayments),
      stats,
      finalCost: likelyFinalCost(stats),
      forecast: cashForecast(stats, today),
      stock: stockLevels(expenses, stockCounts, categories, today),
    };
  }, [project, expenses, categories, contractors, shops, shopPayments, phases, stockCounts, v3, today]);

  if (live(expenses).length === 0 && phases.length === 0) {
    return (
      <div>
        <Header title={t("Dashboard")} />
        {isOwner && !v3 && <DashboardUpdateNotice />}
        <Empty title={t("No entries yet")}>{t("Your spending analysis appears here once you add expenses.")}</Empty>
        {isOwner && v3 && <SetupPhases />}
      </div>
    );
  }

  return (
    <div>
      <Header title={t("Dashboard")} action={<span className="max-w-[45%] truncate text-sm text-ink-soft">{project.name}</span>} />
      <div className="space-y-3">
        <Tiles months={d.months} average={d.average} owed={d.owed} budget={d.budget} area={project.built_up_area ?? null} finalCost={d.finalCost} />
        <Highlights {...d} />
        <div className="grid grid-cols-1 items-start gap-3 lg:grid-cols-2">
          <Spending months={d.chartMonths} maxShown={d.finished ? MONTHS_SHOWN_FINISHED : MONTHS_SHOWN} />
          <div className="space-y-3">
            {v3 ? d.stats.length > 0 ? <Phases stats={d.stats} finalCost={d.finalCost} /> : <SetupPhases /> : isOwner && <DashboardUpdateNotice />}
          </div>
          {d.stats.length > 0 && <ComingMonths forecast={d.forecast} stats={d.stats} />}
          <div className="space-y-3">
            {v3 && <Stock levels={d.stock} stats={d.stats} />}
            <People />
          </div>
        </div>
      </div>
    </div>
  );
}

function Widget({ title, note, action, children }: { title: string; note?: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-surface p-4">
      <div className="mb-3 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-[16px] font-bold text-ink">{title}</h2>
          {note && <p className="mt-0.5 text-[13px] text-ink-soft">{note}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

// ---- headline numbers ----

function Tiles({
  months,
  average,
  owed,
  budget,
  area,
  finalCost,
}: {
  months: ReturnType<typeof monthlySpend>;
  average: number;
  owed: ReturnType<typeof stillToPay>;
  budget: ReturnType<typeof budgetStatus>;
  area: number | null;
  finalCost: number | null;
}) {
  const { t } = useI18n();
  const last = months[months.length - 2];
  const tile = (label: string, value: string, note: string | null, onClick?: () => void) => (
    <Card onClick={onClick} className="p-3.5">
      <p className="text-[13px] text-ink-soft">{label}</p>
      <p className="text-[22px] font-bold leading-tight">{value}</p>
      {note && <p className="mt-0.5 text-xs text-ink-soft">{note}</p>}
    </Card>
  );
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
      {tile(
        t("Total spent"),
        formatINRShort(budget.spent),
        budget.ratio !== null ? t("{pct}% of {budget}", { pct: Math.round(budget.ratio * 100), budget: formatINRShort(budget.budget!) }) : area ? t("{amount} per sq ft so far", { amount: formatINR(Math.round(budget.spent / area)) }) : null,
        () => go("/entries"),
      )}
      {tile(
        t("This month"),
        formatINRShort(months[months.length - 1]?.total ?? 0),
        last ? t("Last month {amount}", { amount: formatINRShort(last.total) }) : null,
        () => go("/entries", { month: "this" }),
      )}
      {finalCost !== null
        ? tile(t("Likely final cost"), formatINRShort(finalCost), area ? t("Estimate, {amount} per sq ft", { amount: formatINR(Math.round(finalCost / area)) }) : t("Estimate"))
        : tile(t("Average per month"), formatINRShort(average), null)}
      {tile(
        t("Still to pay"),
        formatINRShort(owed.toContractors + owed.toShops),
        t("Contractors {a}, shops {b}", { a: formatINRShort(owed.toContractors), b: formatINRShort(owed.toShops) }),
        () => go("/contractors"),
      )}
    </div>
  );
}

// ---- what stands out ----

const MAX_WARNINGS = 4;

const isLow = (s: StockLevel, needed: boolean) => needed && s.daysLeft !== null && s.daysLeft <= 5;

interface Highlight {
  tone: "red" | "amber" | "neutral";
  text: string;
  to?: () => void;
}

function Highlights({
  months,
  stats,
  finalCost,
  forecast,
  stock,
  budget,
}: {
  months: ReturnType<typeof monthlySpend>;
  stats: PhaseStat[];
  finalCost: number | null;
  forecast: ForecastMonth[];
  stock: StockLevel[];
  budget: ReturnType<typeof budgetStatus>;
}) {
  const { categories, contractors, expenses, project } = useStore();
  const { t } = useI18n();
  const monthName = useMonthName();
  const cat = (id: string | null) => t(categories.find((c) => c.id === id)?.name ?? "");

  const list: Highlight[] = [];
  if (budget.level === "over") {
    list.push({ tone: "red", text: t("You have spent {amount} more than the total budget.", { amount: formatINR(-budget.remaining!) }) });
  } else if (finalCost !== null && project.total_budget && finalCost > project.total_budget * 1.01) {
    list.push({ tone: finalCost > project.total_budget * 1.05 ? "red" : "amber", text: t("At this rate the house may cost {amount} more than your budget.", { amount: formatINRShort(finalCost - project.total_budget) }) });
  }
  for (const s of stock) {
    if (!isLow(s, stillNeeded(categories.find((c) => c.id === s.categoryId)?.name ?? "", stats))) continue;
    if (s.daysLeft === 0) {
      list.push({ tone: "red", text: t("{material} is probably finished on site. Count it and order more if needed.", { material: cat(s.categoryId) }) });
    } else {
      list.push({ tone: "red", text: t("{material} may run out in about {n} days. Around {left} {unit} left.", { material: cat(s.categoryId), n: s.daysLeft!, left: qtyFmt.format(s.left!), unit: t(s.unit) }) });
    }
  }
  for (const s of stats) {
    if (s.status === "current" && s.overBy > 0) {
      list.push({ tone: "amber", text: t("{phase} has crossed its expected cost by {amount}.", { phase: t(s.phase.name), amount: formatINRShort(s.overBy) }) });
    }
    if (s.lateDays > 0) list.push({ tone: "amber", text: t("{phase} is {n} days past its planned finish.", { phase: t(s.phase.name), n: s.lateDays }) });
  }
  for (const b of contractors.map((c) => contractorBalance(c, expenses))) {
    if (b.overPaid && b.contractor.is_active) {
      list.push({ tone: "amber", text: t("{name} has been paid {amount} above the agreed amount.", { name: b.contractor.name, amount: formatINR(-b.balance) }), to: () => go(`/contractor/${b.contractor.id}`) });
    }
  }
  for (const r of materialRates(expenses)) {
    const rise = rateRise(r.purchases.map((e) => Number(e.rate)));
    if (rise !== null && rise >= 5) {
      list.push({ tone: "amber", text: t("{material} price is up {pct}%: last paid {rate} / {unit}.", { material: cat(r.categoryId), pct: rise, rate: formatINR(Number(r.last.rate)), unit: t(r.unit) }), to: () => go("/rates") });
    }
  }
  const peak = forecast.reduce<ForecastMonth | null>((m, f) => (f.amount > (m?.amount ?? 0) ? f : m), null);
  // Worst first, and leave room for the plain facts below the warnings.
  const order = { red: 0, amber: 1, neutral: 2 };
  list.sort((a, b) => order[a.tone] - order[b.tone]);
  list.splice(MAX_WARNINGS);

  if (peak && forecast.length > 1) {
    list.push({ tone: "neutral", text: t("Keep about {amount} ready for {month}, mostly for {phase}.", { amount: formatINRShort(peak.amount), month: monthName(peak.key), phase: t(peak.phases[0].phase.name) }) });
  }
  const top = months.reduce<(typeof months)[number] | null>((m, x) => (x.total > (m?.total ?? 0) ? x : m), null);
  if (top && months.length > 1) {
    list.push({ tone: "neutral", text: t("{month} was your costliest month: {amount}, mostly {category}.", { month: monthName(top.key), amount: formatINRShort(top.total), category: cat(top.topCategoryId) }), to: () => go("/entries", { month: top.key }) });
  }
  const cats = byCategory(expenses, categories);
  if (cats.length > 1) {
    const total = sum(live(expenses));
    list.push({ tone: "neutral", text: t("{category} is your biggest cost: {pct}% of everything spent.", { category: t(cats[0].category.name), pct: Math.round((cats[0].total / total) * 100) }), to: () => go("/entries", { category: cats[0].category.id }) });
  }
  if (!list.length) return null;

  const label = { red: t("Act now"), amber: t("Watch"), neutral: t("Know") };
  return (
    <Widget title={t("What stands out")}>
      <ul className="divide-y divide-line">
        {list.map((h, i) => {
          const body = (
            <>
              <span className="w-[4.75rem] shrink-0">
                <Badge tone={h.tone}>{label[h.tone]}</Badge>
              </span>
              <span className="min-w-0 flex-1 text-[15px] leading-snug">{h.text}</span>
            </>
          );
          return (
            <li key={i}>
              {h.to ? (
                <button onClick={h.to} className="flex w-full items-baseline gap-2 py-2.5 text-left">
                  {body}
                  <span className="text-ink-faint" aria-hidden>
                    ›
                  </span>
                </button>
              ) : (
                <div className="flex items-baseline gap-2 py-2.5">{body}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Widget>
  );
}

// ---- column chart shared by past spend and the forecast ----

function Columns({ data, selected, onSelect, soft }: { data: { key: string; value: number }[]; selected: string | null; onSelect: (key: string) => void; soft?: boolean }) {
  const monthName = useMonthName();
  const max = Math.max(1, ...data.map((x) => x.value));
  const peak = data.find((x) => x.value === max)?.key;
  const showAll = data.length <= 6;
  return (
    <div className="flex h-44 gap-0.5 border-b border-line" style={{ marginBottom: 22 }}>
      {data.map((x) => {
        const active = selected === x.key;
        return (
          <button
            key={x.key}
            onClick={() => onSelect(x.key)}
            aria-pressed={active}
            aria-label={`${monthName(x.key)}: ${formatINR(x.value)}`}
            title={`${monthName(x.key)}: ${formatINR(x.value)}`}
            className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
          >
            {(showAll || active || (x.key === peak && !selected)) && x.value > 0 && <span className="mb-1 whitespace-nowrap text-[11px] font-semibold text-ink">{formatINRShort(x.value)}</span>}
            <span
              className={cx(
                "w-full max-w-6 shrink-0 rounded-t group-hover:opacity-80",
                soft ? "border-2 border-b-0 border-dashed border-brand bg-brand/15" : "bg-brand",
                selected && !active && "opacity-40",
              )}
              style={{ height: x.value > 0 ? `max(3px, ${(x.value / max) * 82}%)` : 0 }}
            />
            <span className={cx("absolute top-full mt-1 whitespace-nowrap text-[11px]", active ? "font-bold text-ink" : "text-ink-soft")}>{monthName(x.key, "short")}</span>
          </button>
        );
      })}
    </div>
  );
}

// ---- spend by month and category ----

const MONTHS_SHOWN = 12;
/** A finished house shows its whole build, which often runs past a year. */
const MONTHS_SHOWN_FINISHED = 18;

function Spending({ months, maxShown }: { months: ReturnType<typeof monthlySpend>; maxShown: number }) {
  const { expenses, categories } = useStore();
  const { t } = useI18n();
  const monthName = useMonthName();
  const [categoryId, setCategoryId] = useState("");
  const [month, setMonth] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const all = useMemo(() => live(expenses), [expenses]);
  const inCategory = categoryId ? all.filter((e) => e.category_id === categoryId) : all;
  const shown = months.slice(-maxShown);
  const data = shown.map((m) => ({ key: m.key, value: categoryId ? sum(inCategory.filter((e) => e.expense_date.startsWith(m.key))) : m.total }));

  const inMonth = month ? all.filter((e) => e.expense_date.startsWith(month)) : all;
  const cats = byCategory(inMonth, categories);
  const total = sum(inMonth);
  const kinds = spendByKind(inMonth, categories);
  const parts = [
    { key: "material", label: t("Material"), value: kinds.material, color: "bg-[#257de0] dark:bg-[#338ced]" },
    { key: "labour", label: t("Work"), value: kinds.labour, color: "bg-[#00b894] dark:bg-[#00a888]" },
    { key: "other", label: t("Other"), value: kinds.other, color: "bg-ink-faint" },
  ].filter((p) => p.value > 0);

  return (
    <Widget
      title={t("Spending by month")}
      note={months.length > maxShown && maxShown === MONTHS_SHOWN ? t("Last 12 months. Tap a month to see where the money went.") : t("Tap a month to see where the money went.")}
    >
      <Select aria-label={t("Category")} value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="mb-3">
        <option value="">{t("All categories")}</option>
        {byCategory(all, categories).map((c) => (
          <option key={c.category.id} value={c.category.id}>
            {t(c.category.name)}
          </option>
        ))}
      </Select>
      <Columns data={data} selected={month} onSelect={(k) => setMonth(month === k ? null : k)} />

      <div className="mt-5 flex min-h-8 items-center justify-between gap-2">
        <h3 className="font-semibold">{month ? monthName(month) : t("All months")}</h3>
        {month ? (
          <button onClick={() => setMonth(null)} className="flex items-center gap-1 rounded-full bg-muted px-3 py-1 text-[13px] font-medium">
            {t("All months")} <Icon name="x" className="h-3.5 w-3.5" />
          </button>
        ) : (
          <span className="font-semibold">{formatINR(total)}</span>
        )}
      </div>
      {month && <p className="text-xl font-bold">{formatINR(total)}</p>}

      {parts.length > 0 && (
        <div className="mt-2">
          <div className="flex h-2 gap-0.5 overflow-hidden rounded-full" aria-hidden>
            {parts.map((p) => (
              <span key={p.key} className={p.color} style={{ width: `${(p.value / total) * 100}%` }} />
            ))}
          </div>
          <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-soft">
            {parts.map((p) => (
              <li key={p.key} className="flex items-center gap-1.5">
                <span className={cx("h-2.5 w-2.5 rounded-full", p.color)} />
                {p.label} {formatINRShort(p.value)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {cats.length === 0 ? (
        <p className="mt-3 text-sm text-ink-soft">{t("Nothing spent in this month.")}</p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {(showAll ? cats : cats.slice(0, 6)).map((c) => (
            <li key={c.category.id}>
              <button onClick={() => go("/entries", { category: c.category.id, month: month ?? undefined })} className="block w-full text-left">
                <span className="flex items-baseline justify-between gap-2 text-[15px]">
                  <span className="truncate font-medium">{t(c.category.name)}</span>
                  <span className="shrink-0 tabular-nums">
                    <span className="mr-2 text-[13px] text-ink-soft">{Math.round((c.total / total) * 100)}%</span>
                    <span className="font-semibold">{formatINR(c.total)}</span>
                  </span>
                </span>
                <span className="mt-1 block h-1.5">
                  <span className="block h-full rounded-r bg-brand" style={{ width: `${(c.total / cats[0].total) * 100}%` }} />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {cats.length > 6 && (
        <button onClick={() => setShowAll(!showAll)} className="mt-3 text-sm font-medium text-brand">
          {showAll ? t("Show less") : t("Show all {n} categories", { n: cats.length })}
        </button>
      )}

      <details className="mt-4 text-sm">
        <summary className="cursor-pointer font-medium text-ink-soft">{t("Show as a table")}</summary>
        <table className="mt-2 w-full">
          <thead>
            <tr className="text-left text-[13px] text-ink-soft">
              <th className="py-1 font-medium">{t("Month")}</th>
              <th className="py-1 font-medium">{t("Mostly")}</th>
              <th className="py-1 text-right font-medium">{t("Spent")}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {[...months].reverse().map((m) => (
              <tr key={m.key}>
                <td className="py-1.5">{monthName(m.key)}</td>
                <td className="py-1.5">{t(categories.find((c) => c.id === m.topCategoryId)?.name ?? "—")}</td>
                <td className="py-1.5 text-right tabular-nums">{formatINR(m.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </Widget>
  );
}

// ---- phases ----

function SetupPhases() {
  const { isOwner } = useStore();
  const { t } = useI18n();
  if (!isOwner) return null;
  return (
    <Widget title={t("Plan your phases")}>
      <p className="text-[15px] text-ink-soft">
        {t("Tell the app which phase you are in, your area and your budget. It will then show the cost of each phase, how much money the coming months need, and how much cement, steel, sand and bricks to expect.")}
      </p>
      <Button className="mt-3 w-full" onClick={() => go("/phases")}>
        {t("Set up in one minute")}
      </Button>
    </Widget>
  );
}

function Phases({ stats, finalCost }: { stats: PhaseStat[]; finalCost: number | null }) {
  const { isOwner, reload, toast } = useStore();
  const { t, locale } = useI18n();
  const [busy, setBusy] = useState(false);
  const today = toIsoDate(new Date());
  const lastDone = [...stats].reverse().find((s) => s.status === "done");

  async function mark(s: PhaseStat, done: string | null) {
    if (done && !confirm(t("Mark {phase} as finished today?", { phase: t(s.phase.name) }))) return;
    setBusy(true);
    try {
      await setPhaseDone(s.phase.id, done);
      await reload();
      toast(t("Saved"));
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Widget
      title={t("Cost of each phase")}
      note={finalCost === null ? t("Add your total budget to see what each phase should cost.") : t("Spent so far against the expected cost.")}
      action={
        isOwner && (
          <button onClick={() => go("/phases")} className="shrink-0 text-sm font-medium text-brand">
            {t("Edit plan")}
          </button>
        )
      }
    >
      <ol className="space-y-4">
        {stats.map((s) => {
          const ratio = s.estimate ? s.spent / s.estimate : 0;
          const unrecorded = s.status === "done" && s.count === 0;
          return (
            <li key={s.phase.id} className={cx(s.status === "current" && "-mx-2 rounded-xl bg-muted p-2")}>
              <div className="flex items-baseline justify-between gap-2">
                <span className="min-w-0 font-medium">
                  {t(s.phase.name)} {s.status === "current" && <Badge tone="brand">{t(s.start > today ? "Next" : "Now")}</Badge>}
                  {s.status === "done" && <Badge tone="green">{t("Finished")}</Badge>}
                </span>
                <span className="shrink-0 text-right text-[15px] tabular-nums">
                  <span className="font-semibold">{formatINRShort(s.spent)}</span>
                  {s.estimate !== null && <span className="text-[13px] text-ink-soft"> / {formatINRShort(s.estimate)}</span>}
                </span>
              </div>
              {s.estimate !== null && (
                <div className={cx("mt-1.5 rounded-full", s.status === "current" && "ring-1 ring-line")}>
                  <ProgressBar ratio={ratio} level={ratio > 1.1 ? "over" : ratio > 1 ? "warn" : "ok"} />
                </div>
              )}
              <p className="mt-1 text-[13px] text-ink-soft">
                {formatDate(s.start, locale)} – {formatDate(s.end, locale)}
                {s.overBy > 0 && <span className="font-semibold text-red-700 dark:text-red-400"> · {t("{amount} over", { amount: formatINRShort(s.overBy) })}</span>}
                {s.lateDays > 0 && <span> · {t("{n} days late", { n: s.lateDays })}</span>}
                {unrecorded && <span> · {t("no entries recorded")}</span>}
              </p>
              {isOwner && s.status === "current" && s.start <= today && (
                <div className="mt-2 flex flex-wrap gap-2">
                  <Button variant="secondary" disabled={busy} onClick={() => mark(s, today)}>
                    {t("This phase is finished")}
                  </Button>
                </div>
              )}
              {isOwner && s === lastDone && (
                <button disabled={busy} onClick={() => mark(s, null)} className="mt-0.5 py-1 text-[13px] font-medium text-brand">
                  {t("Not finished yet? Reopen")}
                </button>
              )}
            </li>
          );
        })}
      </ol>
    </Widget>
  );
}

// ---- what is coming ----

function ComingMonths({ forecast, stats }: { forecast: ForecastMonth[]; stats: PhaseStat[] }) {
  const { project } = useStore();
  const { t, locale } = useI18n();
  const monthName = useMonthName();
  const [picked, setPicked] = useState<string | null>(null);
  const hasMoney = forecast.some((f) => f.amount > 0);
  const peak = forecast.reduce<ForecastMonth | null>((m, f) => (f.amount > (m?.amount ?? 0) ? f : m), null);
  const month = forecast.find((f) => f.key === picked) ?? peak;
  const ahead = stats.filter((s) => s.status !== "done");
  if (!ahead.length) return null;
  const needs = ahead.map((s) => ({ s, items: materialNeeds(s.phase.kind, project.built_up_area) })).filter((x) => x.items.length > 0);

  return (
    <Widget title={t("What you will need, and when")} note={t("Estimate, from your budget, phase plan and spending so far.")}>
      {hasMoney ? (
        <>
          <h3 className="mb-2 font-semibold">{t("Money")}</h3>
          <Columns soft data={forecast.map((f) => ({ key: f.key, value: f.amount }))} selected={month?.key ?? null} onSelect={setPicked} />
          {month && (
            <div className="mt-4 rounded-xl bg-muted p-3 text-sm">
              <p className="font-semibold">
                {monthName(month.key)}: {t("about {amount}", { amount: formatINRShort(month.amount) })}
                {month.key === monthKey(new Date()) && <span className="font-normal text-ink-soft"> ({t("rest of the month")})</span>}
              </p>
              <ul className="mt-1 text-ink-soft">
                {month.phases.map((p) => (
                  <li key={p.phase.id} className="flex justify-between gap-2">
                    <span>{t(p.phase.name)}</span>
                    <span className="tabular-nums">{formatINRShort(p.amount)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      ) : (
        <p className="text-sm text-ink-soft">{t("Add your total budget in the phase plan to see how much money each month needs.")}</p>
      )}

      <h3 className="mb-1 mt-5 font-semibold">{t("Materials")}</h3>
      {needs.length > 0 ? (
        <>
          <ul className="divide-y divide-line">
            {needs.map(({ s, items }) => (
              <li key={s.phase.id} className="py-2.5">
                <p className="text-[15px] font-medium">
                  {t(s.phase.name)} <span className="text-[13px] font-normal text-ink-soft">{s.status === "current" ? t("whole phase") : t("from {date}", { date: formatDate(s.start, locale) })}</span>
                </p>
                <p className="mt-0.5 text-sm text-ink-soft">{items.map((n) => `${t(n.material)} ${qtyFmt.format(n.quantity)} ${t(n.unit)}`).join(" · ")}</p>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-ink-soft">{t("Rough rule-of-thumb quantities for {area} sq ft. Confirm with your engineer before ordering.", { area: qtyFmt.format(project.built_up_area!) })}</p>
        </>
      ) : (
        <p className="text-sm text-ink-soft">
          {project.built_up_area ? t("The remaining phases need little cement, steel or sand.") : t("Add your built-up area in the phase plan to see how much cement, steel, sand and bricks each phase needs.")}
        </p>
      )}
    </Widget>
  );
}

// ---- stock on site ----

function Stock({ levels, stats }: { levels: StockLevel[]; stats: PhaseStat[] }) {
  const { project, categories, canWrite, reload, toast } = useStore();
  const { t, locale } = useI18n();
  const [counting, setCounting] = useState<string | null>(null);
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);
  const today = toIsoDate(new Date());

  async function save(s: StockLevel) {
    setBusy(true);
    try {
      await saveStockCount(project.id, { category_id: s.categoryId, unit: s.unit, quantity_left: Number(value), count_date: today });
      await reload();
      setCounting(null);
      toast(t("Saved"));
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Widget title={t("Material left on site")} note={levels.length ? t("Count what is left once a week. The app works out how fast it is used.") : undefined}>
      {levels.length === 0 ? (
        <p className="text-sm text-ink-soft">{t("When you add a purchase, fill in the quantity (e.g. 50 bags). It will show up here.")}</p>
      ) : (
        <ul className="divide-y divide-line">
          {levels.map((s) => {
            const key = `${s.categoryId}|${s.unit}`;
            const low = isLow(s, stillNeeded(categories.find((c) => c.id === s.categoryId)?.name ?? "", stats));
            const since = s.lastCount ? daysBetween(s.lastCount.count_date, today) : 0;
            return (
              <li key={key} className="py-3 first:pt-0">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-medium">{t(categories.find((c) => c.id === s.categoryId)?.name ?? "")}</p>
                    {s.left !== null ? (
                      <p className="text-xl font-bold">
                        {s.estimated && <span className="text-[13px] font-normal text-ink-soft">{t("about")} </span>}
                        {qtyFmt.format(s.left)} <span className="text-sm font-semibold">{t(s.unit)}</span> {low && <Badge tone="red">{t("Running low")}</Badge>}
                      </p>
                    ) : (
                      <p className="text-sm text-ink-soft">{t("Not counted yet")}</p>
                    )}
                  </div>
                  {canWrite && counting !== key && (
                    <Button
                      variant="secondary"
                      className="shrink-0"
                      onClick={() => {
                        setCounting(key);
                        setValue("");
                      }}
                    >
                      {t("Count now")}
                    </Button>
                  )}
                </div>
                <p className="mt-0.5 text-[13px] text-ink-soft">
                  {[
                    t("Bought {n} {unit} in all", { n: qtyFmt.format(s.bought), unit: t(s.unit) }),
                    s.perDay !== null && t("uses about {n} a day", { n: qtyFmt.format(s.perDay) }),
                    s.daysLeft !== null && s.daysLeft > 0 && !low && t("lasts about {n} days", { n: s.daysLeft }),
                    s.lastCount && t("counted {date}", { date: formatDate(s.lastCount.count_date, locale) }),
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                {since > 14 && <p className="text-[13px] font-medium text-amber-700 dark:text-amber-400">{t("Last count is {n} days old. Count again for a better figure.", { n: since })}</p>}
                {counting === key && (
                  <form
                    className="mt-2"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void save(s);
                    }}
                  >
                    <label className="block text-[13px] font-medium text-ink-soft" htmlFor="stock-left">
                      {t("How many {unit} are left today?", { unit: t(s.unit) })}
                    </label>
                    <div className="mt-1 flex gap-2">
                      <Input id="stock-left" autoFocus required type="number" inputMode="decimal" min={0} step="any" value={value} onChange={(e) => setValue(e.target.value)} />
                      <Button type="submit" disabled={busy || value === ""}>
                        {t("Save")}
                      </Button>
                      <Button type="button" variant="ghost" onClick={() => setCounting(null)}>
                        {t("Cancel")}
                      </Button>
                    </div>
                    <p className="mt-1 text-xs text-ink-soft">{t("Add today's purchases first, then count.")}</p>
                  </form>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Widget>
  );
}

// ---- who paid ----

function People() {
  const { expenses, nameOf } = useStore();
  const { t } = useI18n();
  const rows = useMemo(() => spendByPerson(expenses), [expenses]);
  if (rows.length < 2) return null;
  return (
    <Widget title={t("Who gave the money")} note={t("Shop credit is not counted here.")}>
      <ul className="space-y-2.5">
        {rows.map((r) => (
          <li key={r.userId ?? "none"}>
            <div className="flex justify-between gap-2 text-[15px]">
              <span className="truncate font-medium">{r.userId ? t(nameOf(r.userId)) : t("Not recorded")}</span>
              <span className="font-semibold tabular-nums">{formatINR(r.total)}</span>
            </div>
            <div className="mt-1 h-1.5">
              <div className="h-full rounded-r bg-brand" style={{ width: `${(r.total / rows[0].total) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </Widget>
  );
}
