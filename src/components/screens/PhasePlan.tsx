"use client";
import { useState } from "react";
import { guessDoneDates, PHASE_TEMPLATES } from "@/lib/analytics";
import { savePhases, updateProject } from "@/lib/data";
import { formatINR } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { live } from "@/lib/totals";
import { toIsoDate } from "@/lib/voice-parse";
import { useStore } from "../store";
import { back } from "../router";
import { Button, Card, cx, Empty, Field, Header, Input, SectionTitle, Select } from "../ui";

interface Row {
  kind: string;
  name: string;
  share: number;
  days: string;
  budget: string;
  doneOn: string;
}

/** Set up or change the house's phases: where you are now, how long each takes and what it should cost. */
export function PhasePlan() {
  const { project, phases, expenses, isOwner, v3, reload, toast } = useStore();
  const { t } = useI18n();
  const today = toIsoDate(new Date());
  const isNew = phases.length === 0;

  const [start, setStart] = useState(() => {
    if (project.start_date) return project.start_date;
    const first = live(expenses).reduce((m, e) => (e.expense_date < m ? e.expense_date : m), today);
    return first;
  });
  const [area, setArea] = useState(project.built_up_area ? String(project.built_up_area) : "");
  const [budget, setBudget] = useState(project.total_budget ? String(project.total_budget) : "");
  const [rows, setRows] = useState<Row[]>(() =>
    isNew
      ? PHASE_TEMPLATES.map((p) => ({ kind: p.kind, name: p.name, share: p.share, days: String(p.days), budget: "", doneOn: "" }))
      : [...phases]
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((p) => ({ kind: p.kind, name: p.name, share: p.share_pct, days: String(p.planned_days), budget: p.budget != null ? String(p.budget) : "", doneOn: p.done_on ?? "" })),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const firstOpen = rows.findIndex((r) => !r.doneOn);
  const current = firstOpen === -1 ? rows.length : firstOpen;
  const setRow = (i: number, patch: Partial<Row>) => setRows((x) => x.map((r, j) => (j === i ? { ...r, ...patch } : r)));

  function pickCurrent(index: number, from = start) {
    const guesses = guessDoneDates(rows.map((r) => Number(r.days) || 30), index, from, today);
    // Keep finish dates that are already known; only guess the missing ones.
    setRows((x) => x.map((r, i) => ({ ...r, doneOn: i < index ? (isNew ? "" : r.doneOn) || guesses[i]! : "" })));
  }

  if (!v3 || !isOwner) {
    return (
      <div>
        <Header title={t("Construction phases")} onBack={() => back("/dashboard")} />
        <Empty title={t("Only the owner can plan phases.")} />
      </div>
    );
  }

  async function submit() {
    const done = rows.slice(0, current).map((r) => r.doneOn);
    const inOrder = done.every((d, i) => d >= (i ? done[i - 1] : start) && d <= today);
    if (!start || !inOrder) {
      setError(t("Finish dates must be in order, after the start date and not in the future."));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await updateProject(project.id, { start_date: start, built_up_area: Number(area) || null, total_budget: Number(budget) || null });
      await savePhases(
        project.id,
        rows.map((r, i) => ({
          kind: r.kind,
          name: r.name.trim() || r.kind,
          sort_order: i + 1,
          planned_days: Math.max(1, Math.round(Number(r.days)) || 30),
          share_pct: r.share,
          budget: r.budget ? Number(r.budget) : null,
          done_on: r.doneOn || null,
        })),
      );
      await reload();
      toast(t("Saved"));
      back("/dashboard");
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div>
      <Header title={t("Construction phases")} onBack={() => back("/dashboard")} />
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label={t("Which phase are you in now?")}>
          <Select value={current} onChange={(e) => pickCurrent(Number(e.target.value))}>
            {rows.map((r, i) => (
              <option key={r.kind} value={i}>
                {i + 1}. {t(r.name)}
              </option>
            ))}
            <option value={rows.length}>{t("All phases finished")}</option>
          </Select>
        </Field>
        <Field label={t("Construction started on")}>
          <Input
            type="date"
            required
            value={start}
            onChange={(e) => {
              setStart(e.target.value);
              if (isNew && e.target.value) pickCurrent(current, e.target.value);
            }}
          />
        </Field>
        <Field label={t("Built-up area, all floors (sq ft)")} hint={t("Used for cost per sq ft and to estimate cement, steel, sand and bricks.")}>
          <Input type="number" inputMode="numeric" min={0} value={area} onChange={(e) => setArea(e.target.value)} placeholder={t("e.g. 2400")} />
        </Field>
        <Field
          label={t("Total budget (₹)")}
          hint={
            Number(budget) > 0
              ? formatINR(Number(budget))
              : Number(area) > 0
                ? t("Not sure? Hyderabad guides quote about ₹1,550 to ₹2,500 per sq ft, so {low} to {high} for this area.", { low: formatINR(Number(area) * 1550), high: formatINR(Number(area) * 2500) })
                : t("Needed to estimate what each phase will cost.")
          }
        >
          <Input type="number" inputMode="numeric" min={0} value={budget} onChange={(e) => setBudget(e.target.value)} />
        </Field>

        <details open={!isNew}>
          <summary className="cursor-pointer text-[15px] font-semibold text-brand">{t("Adjust days and cost of each phase")}</summary>
          <p className="mt-2 text-[13px] text-ink-soft">{t("These start from typical figures for a house. Change them when you know better.")}</p>
          <div className="mt-3 space-y-3">
            {rows.map((r, i) => {
              const typical = Number(budget) > 0 ? Math.round((Number(budget) * r.share) / 100) : null;
              return (
                <Card key={r.kind} className={cx("space-y-2", i === current && "border-brand")}>
                  <Input aria-label={t("Name")} value={isNew || r.name === PHASE_TEMPLATES.find((p) => p.kind === r.kind)?.name ? t(r.name) : r.name} onChange={(e) => setRow(i, { name: e.target.value })} className="font-semibold" />
                  <div className="grid grid-cols-2 gap-2">
                    <Field label={t("Expected cost (₹)")}>
                      <Input type="number" inputMode="numeric" min={0} value={r.budget} onChange={(e) => setRow(i, { budget: e.target.value })} placeholder={typical ? String(typical) : `${r.share}%`} />
                    </Field>
                    {i < current ? (
                      <Field label={t("Finished on")}>
                        <Input type="date" required max={today} value={r.doneOn} onChange={(e) => e.target.value && setRow(i, { doneOn: e.target.value })} />
                      </Field>
                    ) : (
                      <Field label={t("Planned days")}>
                        <Input type="number" inputMode="numeric" min={1} value={r.days} onChange={(e) => setRow(i, { days: e.target.value })} />
                      </Field>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        </details>
        {error && <p className="text-sm font-medium text-red-600">{error}</p>}
        <Button type="submit" disabled={busy} className="min-h-12 w-full text-base">
          {t(busy ? "Saving…" : "Save")}
        </Button>
      </form>
      <SectionTitle>{t("How it works")}</SectionTitle>
      <p className="text-sm text-ink-soft">
        {t("Entries go to the phase that was running on their date, so there is nothing extra to fill in. You can pick another phase inside an entry, for example for tiles bought early.")}
      </p>
    </div>
  );
}
