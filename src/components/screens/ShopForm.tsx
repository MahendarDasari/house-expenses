"use client";
import { useState } from "react";
import { saveShop } from "@/lib/data";
import type { Shop } from "@/lib/types";
import { useI18n } from "@/lib/i18n";
import { useStore } from "../store";
import { go } from "../router";
import { Button, Field, Header, Input, Select } from "../ui";

export function ShopForm({ existing, onDone }: { existing?: Shop; onDone: () => void }) {
  const { project, categories, reload, toast } = useStore();
  const { t } = useI18n();
  const [name, setName] = useState(existing?.name ?? "");
  const [phone, setPhone] = useState(existing?.phone ?? "");
  const [categoryId, setCategoryId] = useState(existing?.category_id ?? "");
  const [opening, setOpening] = useState(existing?.opening_due ? String(existing.opening_due) : "");
  const [active, setActive] = useState(existing?.is_active ?? true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div>
      <Header title={t(existing ? "Edit shop" : "Add shop")} onBack={onDone} />
      <form
        className="space-y-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            const saved = await saveShop(project.id, {
              id: existing?.id,
              name: name.trim(),
              phone: phone.trim() || null,
              category_id: categoryId || null,
              opening_due: Number(opening) || 0,
              is_active: active,
            });
            await reload();
            toast(existing ? t("Saved") : t("{name} added", { name: saved.name }));
            if (existing) onDone();
            else go(`/shop/${saved.id}`);
          } catch (err) {
            setError((err as Error).message);
            setBusy(false);
          }
        }}
      >
        <Field label={t("Shop name")}>
          <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder={t("Shop name, e.g. Sri Sai Hardware")} />
        </Field>
        <Field label={t("Mainly sells (optional)")}>
          <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)}>
            <option value="">—</option>
            {categories
              .filter((c) => !c.is_hidden || c.id === categoryId)
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {t(c.name)}
                </option>
              ))}
          </Select>
        </Field>
        <Field label={t("Phone (optional)")} hint={t("Used to send them their statement on WhatsApp.")}>
          <Input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </Field>
        <Field label={t("Already owed before using this app (₹, optional)")}>
          <Input type="number" inputMode="numeric" min={0} value={opening} onChange={(e) => setOpening(e.target.value)} />
        </Field>
        {existing && (
          <label className="flex items-center gap-3 text-[15px]">
            <input type="checkbox" checked={!active} onChange={(e) => setActive(!e.target.checked)} className="h-5 w-5 accent-[var(--color-brand)]" />
            {t("No longer buying here (hide from the pick list)")}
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
