"use client";
import { useState } from "react";
import { saveContractor } from "@/lib/data";
import type { Contractor } from "@/lib/types";
import { useStore } from "../store";
import { go } from "../router";
import { Button, Field, Header, Input, Select, Textarea } from "../ui";
import { useI18n } from "@/lib/i18n";

export function ContractorForm({ existing, onDone }: { existing?: Contractor; onDone: () => void }) {
  const { project, categories, reload, toast } = useStore();
  const { t } = useI18n();
  const [name, setName] = useState(existing?.name ?? "");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [categoryId, setCategoryId] = useState(existing?.category_id ?? categories.find((c) => !c.is_hidden)?.id ?? "");
  const [agreed, setAgreed] = useState(existing ? String(existing.agreed_amount) : "");
  const [revised, setRevised] = useState(existing?.revised_amount != null ? String(existing.revised_amount) : "");
  const [startDate, setStartDate] = useState(existing?.start_date ?? "");
  const [work, setWork] = useState(existing?.work_description ?? "");
  const [active, setActive] = useState(existing?.is_active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const saved = await saveContractor(project.id, {
        id: existing?.id,
        name: name.trim(),
        phone: phone.trim() || null,
        category_id: categoryId || null,
        agreed_amount: Number(agreed) || 0,
        revised_amount: existing && revised !== "" ? Number(revised) : null,
        start_date: startDate || null,
        work_description: work.trim() || null,
        is_active: active,
      });
      await reload();
      toast(existing ? t("Contractor updated") : t("{name} added", { name: saved.name }));
      if (existing) onDone();
      else go(`/contractor/${saved.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div>
      <Header title={t(existing ? "Edit contractor" : "Add contractor")} onBack={onDone} />
      <form onSubmit={submit} className="space-y-4">
        <Field label={t("Name")}>
          <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder={t("e.g. Ramesh (mason)")} />
        </Field>
        <Field label={t("Trade / category")}>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            {categories
              .filter((c) => !c.is_hidden || c.id === categoryId)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.name)}
                </option>
              ))}
          </Select>
        </Field>
        <Field label={t("Agreed amount for the work (₹)")} hint={existing ? t("The original agreed figure. Use Revised below if it changed.") : undefined}>
          <Input type="number" inputMode="numeric" min={0} value={agreed} onChange={(e) => setAgreed(e.target.value)} placeholder="e.g. 350000" />
        </Field>
        {existing && (
          <Field label={t("Revised agreed amount (₹, optional)")} hint={t("Fill this if extra work was agreed. Balance uses the revised figure.")}>
            <Input type="number" inputMode="numeric" min={0} value={revised} onChange={(e) => setRevised(e.target.value)} />
          </Field>
        )}
        <Field label={t("Phone (optional)")}>
          <Input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label={t("Start date (optional)")}>
          <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </Field>
        <Field label={t("Work description (optional)")}>
          <Textarea rows={2} value={work} onChange={(e) => setWork(e.target.value)} placeholder={t("e.g. Full brick work, plastering both floors")} />
        </Field>
        {existing && (
          <label className="flex items-center gap-3 text-[15px]">
            <input type="checkbox" checked={!active} onChange={(e) => setActive(!e.target.checked)} className="h-5 w-5 accent-[var(--color-brand)]" />
            {t("Work finished (hide from the main list)")}
          </label>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <Button type="submit" className="w-full min-h-12" disabled={busy}>
          {busy ? t("Saving…") : t("Save")}
        </Button>
      </form>
    </div>
  );
}
