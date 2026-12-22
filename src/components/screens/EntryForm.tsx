"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { parseVoice } from "@/lib/voice-parse";
import { toIsoDate } from "@/lib/voice-parse";
import { wouldExceedAgreed } from "@/lib/totals";
import { formatINR } from "@/lib/format";
import {
  loadCategoriesFor,
  matchCategoryByName,
  saveShop,
  deleteAttachment,
  listAttachments,
  restoreExpense,
  saveExpense,
  signedUrl,
  softDeleteExpense,
  uploadAttachment,
  type ExpenseInput,
} from "@/lib/data";
import { ENTRY_TYPE_LABEL, PAYMENT_MODE_LABEL, UNITS, type Attachment, type EntryType, type PaymentMode } from "@/lib/types";
import { splitAmount } from "@/lib/totals";
import { phaseOnDate } from "@/lib/analytics";
import { useStore } from "../store";
import { back, go } from "../router";
import { useSpeech } from "../useSpeech";
import { Button, Chip, cx, Field, Header, Icon, Input, Select, Textarea } from "../ui";
import { translate, useI18n, type Lang } from "@/lib/i18n";

interface FormState {
  date: string;
  amount: string;
  categoryId: string;
  contractorId: string;
  entryType: EntryType;
  paidTo: string;
  paymentMode: PaymentMode | "";
  paidBy: string;
  note: string;
  transcript: string;
  shopId: string;
  onCredit: boolean;
  quantity: string;
  unit: string;
  rate: string;
  phaseId: string;
}

const LAST_KEY = "lastEntryDefaults";

function lastDefaults(): Partial<Pick<FormState, "categoryId" | "paymentMode" | "paidBy">> {
  try {
    return JSON.parse(localStorage.getItem(LAST_KEY) ?? "{}");
  } catch {
    return {};
  }
}

export function EntryForm({ id, params }: { id?: string; params: URLSearchParams }) {
  const store = useStore();
  const { t, lang } = useI18n();
  const [voiceLang, setVoiceLang] = useState<Lang>(() => (typeof window !== "undefined" && (localStorage.getItem("voiceLang") as Lang)) || lang);
  const { project, categories, contractors, expenses, members, profiles, user, canWrite, isOwner, reload, toast, shops, v2, projects, v3, phases } = store;
  const existing = id ? expenses.find((e) => e.id === id) : undefined;
  const readOnly = !canWrite || (existing && !isOwner && existing.created_by !== user.id);

  const initial = useMemo<FormState>(() => {
    if (existing) {
      return {
        date: existing.expense_date,
        amount: String(existing.amount),
        categoryId: existing.category_id,
        contractorId: existing.contractor_id ?? "",
        entryType: existing.entry_type,
        paidTo: existing.paid_to ?? "",
        paymentMode: existing.payment_mode ?? "",
        paidBy: existing.paid_by_user_id ?? "",
        note: existing.note ?? "",
        transcript: existing.voice_transcript ?? "",
        shopId: existing.shop_id ?? "",
        onCredit: Boolean(existing.on_credit),
        quantity: existing.quantity != null ? String(existing.quantity) : "",
        unit: existing.unit ?? "",
        rate: existing.rate != null ? String(existing.rate) : "",
        phaseId: existing.phase_id ?? "",
      };
    }
    const last = typeof window !== "undefined" ? lastDefaults() : {};
    const contractor = contractors.find((c) => c.id === params.get("contractor"));
    const visibleCat = (cid?: string | null) => (cid && categories.some((c) => c.id === cid && !c.is_hidden) ? cid : "");
    return {
      date: toIsoDate(new Date()),
      amount: "",
      categoryId: contractor?.category_id || visibleCat(params.get("category")) || visibleCat(last.categoryId) || "",
      contractorId: contractor?.id ?? "",
      entryType: contractor ? "advance" : "expense",
      paidTo: "",
      paymentMode: last.paymentMode ?? "",
      paidBy: last.paidBy && members.some((m) => m.user_id === last.paidBy) ? last.paidBy : user.id,
      note: "",
      transcript: "",
      shopId: shops.find((s) => s.id === params.get("shop"))?.id ?? "",
      onCredit: params.get("credit") === "1",
      quantity: "",
      unit: "",
      rate: "",
      phaseId: "",
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [existing?.id]);

  const [f, setF] = useState<FormState>(initial);
  const [missing, setMissing] = useState<Set<keyof FormState>>(new Set());
  const [heard, setHeard] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [showQty, setShowQty] = useState(Boolean(existing?.quantity));
  const writableOtherHouses = projects.filter((p) => p.project.id !== project.id && p.role !== "viewer");
  const [split, setSplit] = useState<{ projectId: string; percent: number } | null>(null);
  const [newShopName, setNewShopName] = useState<string | null>(null);
  const amountRef = useRef<HTMLInputElement>(null);
  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => {
    setF((p) => ({ ...p, [k]: v }));
    setMissing((m) => {
      if (!m.has(k)) return m;
      const n = new Set(m);
      n.delete(k);
      return n;
    });
  };

  useEffect(() => {
    if (id) void listAttachments(id).then(setAttachments).catch(() => setAttachments([]));
  }, [id]);

  const speech = useSpeech((text) => {
    const d = parseVoice(text, {
      categories: categories.filter((c) => !c.is_hidden),
      contractors: contractors.filter((c) => c.is_active),
      shops: v2 ? shops.filter((s) => s.is_active) : [],
    });
    setHeard(text);
    setF((p) => ({
      ...p,
      date: d.date ?? p.date,
      amount: d.amount !== undefined ? String(d.amount) : p.amount,
      categoryId: d.categoryId ?? p.categoryId,
      contractorId: d.contractorId ?? (d.categoryId && d.categoryId !== p.categoryId ? "" : p.contractorId),
      entryType: d.entryType ?? (d.contractorId ? "advance" : p.entryType),
      paymentMode: d.paymentMode ?? p.paymentMode,
      paidTo: d.paidTo ?? p.paidTo,
      note: p.note ? p.note : text,
      transcript: text,
      shopId: d.shopId ?? p.shopId,
      onCredit: d.onCredit ?? p.onCredit,
      quantity: d.quantity !== undefined ? String(d.quantity) : p.quantity,
      unit: d.unit ?? p.unit,
      rate: d.rate !== undefined ? String(d.rate) : p.rate,
    }));
    if (d.quantity || d.rate) setShowQty(true);
    const miss = new Set<keyof FormState>();
    if (d.amount === undefined) miss.add("amount");
    if (!d.categoryId) miss.add("categoryId");
    if (!d.date) miss.add("date");
    if (!d.paymentMode && !d.onCredit) miss.add("paymentMode");
    setMissing(miss);
  }, voiceLang === "te" ? "te-IN" : "en-IN");

  // Voice mode from the "Speak" button: try to start listening straight away.
  useEffect(() => {
    if (params.get("voice") === "1" && speech.supported && !id) speech.start();
    else if (!id && params.get("voice") !== "1") amountRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [speech.supported]);

  const visibleCats = categories.filter((c) => !c.is_hidden || c.id === f.categoryId);
  const catContractors = contractors.filter((c) => (c.is_active || c.id === f.contractorId) && (!f.categoryId || c.category_id === f.categoryId));
  const contractor = contractors.find((c) => c.id === f.contractorId);
  const amountNum = Number(f.amount);
  const overWarn =
    contractor && amountNum > 0 ? wouldExceedAgreed(contractor, expenses, amountNum, existing?.id) : undefined;
  const paidToOptions = useMemo(
    () => Array.from(new Set(expenses.map((e) => e.paid_to?.trim()).filter(Boolean) as string[])).sort(),
    [expenses],
  );
  const people = members
    .filter((m) => m.user_id)
    .map((m) => ({ id: m.user_id!, name: profiles.find((p) => p.id === m.user_id)?.display_name || m.invited_email || "Member" }));

  async function submit(addAnother: boolean) {
    setError(null);
    const miss = new Set<keyof FormState>();
    if (!(amountNum > 0)) miss.add("amount");
    if (!f.categoryId) miss.add("categoryId");
    if (!f.date) miss.add("date");
    if (miss.size) {
      setMissing(miss);
      setError(t("Fill in the highlighted fields."));
      return;
    }
    setBusy(true);
    const shop = shops.find((s) => s.id === f.shopId);
    const qty = Number(f.quantity) || null;
    const rate = Number(f.rate) || null;
    const total = Math.round(amountNum * 100) / 100;
    const otherHouse = split ? projects.find((p) => p.project.id === split.projectId) : undefined;
    const [myShare, otherShare] = otherHouse ? splitAmount(total, split!.percent) : [total, 0];
    const splitGroup = otherHouse ? (existing?.split_group ?? crypto.randomUUID()) : (existing?.split_group ?? null);
    const input: ExpenseInput = {
      expense_date: f.date,
      amount: myShare,
      category_id: f.categoryId,
      contractor_id: f.contractorId || null,
      entry_type: f.contractorId ? (f.entryType === "expense" ? "advance" : f.entryType) : f.entryType,
      paid_to: (shop && !f.contractorId ? shop.name : f.paidTo.trim()) || null,
      payment_mode: f.onCredit && shop ? null : f.paymentMode || null,
      paid_by_user_id: f.paidBy || null,
      note: f.note.trim() || null,
      voice_transcript: f.transcript || null,
      shop_id: f.contractorId ? null : f.shopId || null,
      on_credit: Boolean(!f.contractorId && f.shopId && f.onCredit),
      quantity: qty && otherHouse ? Math.round(qty * split!.percent * 10) / 1000 : qty,
      unit: qty ? f.unit.trim() || null : null,
      rate: qty ? rate : null,
      split_group: splitGroup,
      split_total: otherHouse ? total : (existing?.split_total ?? null),
      phase_id: f.phaseId || null,
    };
    try {
      const saved = await saveExpense(project.id, input, existing?.id, v2, v3);
      if (otherHouse) {
        // The other building's share goes in as its own entry, under the category with the same name there.
        const theirCats = await loadCategoriesFor(otherHouse.project.id);
        const catName = categories.find((c) => c.id === f.categoryId)?.name ?? "Miscellaneous";
        const theirCat = matchCategoryByName(catName, theirCats);
        if (theirCat) {
          await saveExpense(
            otherHouse.project.id,
            {
              ...input,
              amount: otherShare,
              category_id: theirCat.id,
              contractor_id: null,
              entry_type: "expense",
              shop_id: null,
              on_credit: false,
              phase_id: null,
              quantity: qty ? Math.round((qty * (100 - split!.percent)) / 100 * 1000) / 1000 : null,
              note: [`${t("Split from {house}", { house: project.name })}`, input.note].filter(Boolean).join(" · "),
            },
            undefined,
            v2,
            v3,
          );
        }
      }
      localStorage.setItem(LAST_KEY, JSON.stringify({ categoryId: f.categoryId, paymentMode: f.paymentMode, paidBy: f.paidBy }));
      let photoFailed = false;
      for (const file of files) {
        try {
          await uploadAttachment(project.id, saved.id, file);
        } catch {
          photoFailed = true;
        }
      }
      await reload();
      toast(photoFailed ? t("Saved, but a photo didn't upload. Open the entry to try again.") : existing ? t("Entry updated") : t("Saved {amount}", { amount: formatINR(input.amount) }));
      if (addAnother) {
        go("/add", { n: String(Date.now()) });
      } else if (existing) {
        back("/entries");
      } else {
        go(contractor ? `/contractor/${contractor.id}` : "/");
      }
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  async function remove() {
    if (!existing || !confirm(t("Delete this entry? The owner can restore it for 30 days."))) return;
    setBusy(true);
    try {
      await softDeleteExpense(existing.id);
      await reload();
      toast(t("Entry deleted"));
      back("/entries");
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  async function restore() {
    if (!existing) return;
    await restoreExpense(existing.id);
    await reload();
    toast(t("Entry restored"));
  }

  if (id && !existing) {
    return (
      <div>
        <Header title={t("Entry")} onBack={() => back("/entries")} />
        <p className="text-ink-soft">{t("This entry no longer exists.")}</p>
      </div>
    );
  }

  const title = t(existing ? (readOnly ? "Entry" : "Edit entry") : "Add entry");

  return (
    <div>
      <Header title={title} onBack={() => back("/")} />

      {existing?.deleted_at && (
        <div className="mb-3 flex items-center justify-between rounded-xl bg-red-50 p-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          <span>{t("This entry was deleted.")}</span>
          {isOwner && (
            <Button variant="secondary" onClick={restore}>
              {t("Restore")}
            </Button>
          )}
        </div>
      )}

      {!readOnly && speech.supported && (
        <div className={cx("mb-4 rounded-2xl border p-3", speech.listening ? "border-brand bg-brand/5" : "border-line bg-surface")}>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={speech.listening ? speech.stop : speech.start}
              aria-label={t(speech.listening ? "Stop listening" : "Speak the entry")}
              className={cx(
                "flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-white",
                speech.listening ? "mic-live bg-red-500" : "bg-brand",
              )}
            >
              <Icon name={speech.listening ? "x" : "mic"} className="h-7 w-7" />
            </button>
            <div className="min-w-0 text-sm">
              {speech.listening ? (
                <p className="font-medium text-ink">{speech.interim || t("Listening… speak now")}</p>
              ) : heard ? (
                <>
                  <p className="text-ink-soft">{t("Heard:")}</p>
                  <p className="font-medium text-ink">“{heard}”</p>
                  {missing.size > 0 && <p className="mt-0.5 text-amber-700 dark:text-amber-400">{t("Check the highlighted fields.")}</p>}
                </>
              ) : (
                <>
                  <p className="font-medium text-ink">{t("Tap and say it")}</p>
                  <p className="text-ink-soft">{voiceLang === "te" ? translate("te", "“Today paid mason Ramesh 5000 advance by UPI”") : "“Today paid mason Ramesh 5000 advance by UPI”"}</p>
                </>
              )}
            </div>
          </div>
          <div className="mt-3 flex items-center gap-2 text-[13px] text-ink-soft">
            <span>{t("Voice language")}:</span>
            {(["te", "en"] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => {
                  localStorage.setItem("voiceLang", l);
                  setVoiceLang(l);
                }}
                aria-pressed={voiceLang === l}
                className={cx("rounded-full border px-2.5 py-1 font-semibold", voiceLang === l ? "border-brand bg-brand text-white" : "border-line text-ink")}
              >
                {l === "te" ? "తెలుగు" : "English"}
              </button>
            ))}
          </div>
          {speech.error && <p className="mt-2 text-sm text-red-600">{t(speech.error)}</p>}
        </div>
      )}

      <fieldset disabled={readOnly || busy} className="space-y-4">
        <Field label={t("Amount (₹)")} invalid={missing.has("amount")}>
          <Input
            ref={amountRef}
            type="number"
            inputMode="decimal"
            min={0}
            step="0.01"
            placeholder="0"
            value={f.amount}
            invalid={missing.has("amount")}
            onChange={(e) => set("amount", e.target.value)}
            className="min-h-16 text-3xl font-bold tabular-nums"
          />
        </Field>
        {overWarn?.exceeds && (
          <p className="-mt-2 rounded-lg bg-amber-50 p-2 text-[13px] text-amber-800 dark:bg-amber-950 dark:text-amber-300">
            {t("This takes {name} to {paid}, above the agreed {agreed}. You can still save it.", { name: contractor!.name, paid: formatINR(overWarn.newPaid), agreed: formatINR(overWarn.agreed) })}
          </p>
        )}

        <Field label={t("Date")} invalid={missing.has("date")}>
          <div className="flex gap-2">
            <Input type="date" value={f.date} max="2100-12-31" invalid={missing.has("date")} onChange={(e) => set("date", e.target.value)} />
            <Button type="button" variant="secondary" onClick={() => set("date", toIsoDate(new Date()))}>
              {t("Today")}
            </Button>
          </div>
        </Field>

        <div>
          <span className={cx("mb-1.5 block text-[13px] font-medium", missing.has("categoryId") ? "text-amber-700 dark:text-amber-400" : "text-ink-soft")}>
            {t("Category")}
          </span>
          <div className="flex flex-wrap gap-2">
            {visibleCats.map((c) => (
              <Chip
                key={c.id}
                active={f.categoryId === c.id}
                invalid={missing.has("categoryId")}
                onClick={() => {
                  set("categoryId", c.id);
                  if (contractor && contractor.category_id !== c.id) set("contractorId", "");
                }}
              >
                {t(c.name)}
              </Chip>
            ))}
          </div>
        </div>

        {(catContractors.length > 0 || f.contractorId) && (
          <Field label={t("Contractor (optional)")} hint={contractor ? undefined : t("Pick one to count this payment against their agreed amount.")}>
            <Select
              value={f.contractorId}
              onChange={(e) => {
                const c = contractors.find((x) => x.id === e.target.value);
                set("contractorId", e.target.value);
                if (c?.category_id) set("categoryId", c.category_id);
                if (c && f.entryType === "expense") set("entryType", "advance");
                if (!c && f.entryType !== "expense") set("entryType", "expense");
              }}
            >
              <option value="">{t("None (general expense)")}</option>
              {catContractors.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          </Field>
        )}

        {v2 && !f.contractorId && (
          <div className="space-y-2">
            <Field label={t("Shop (optional)")}>
              <Select
                value={newShopName !== null ? "__new" : f.shopId}
                onChange={(e) => {
                  if (e.target.value === "__new") {
                    setNewShopName("");
                    return;
                  }
                  setNewShopName(null);
                  set("shopId", e.target.value);
                  if (!e.target.value) set("onCredit", false);
                  const sh = shops.find((x) => x.id === e.target.value);
                  if (sh?.category_id && !f.categoryId) set("categoryId", sh.category_id);
                }}
              >
                <option value="">{t("No shop")}</option>
                {shops
                  .filter((x) => x.is_active || x.id === f.shopId)
                  .map((x) => (
                    <option key={x.id} value={x.id}>
                      {x.name}
                    </option>
                  ))}
                <option value="__new">{t("+ New shop…")}</option>
              </Select>
            </Field>
            {newShopName !== null && (
              <div className="flex gap-2">
                <Input autoFocus value={newShopName} onChange={(e) => setNewShopName(e.target.value)} placeholder={t("Shop name, e.g. Sri Sai Hardware")} />
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!newShopName.trim()}
                  onClick={async () => {
                    try {
                      const sh = await saveShop(project.id, { name: newShopName.trim(), category_id: f.categoryId || null });
                      await reload();
                      setNewShopName(null);
                      set("shopId", sh.id);
                    } catch (err) {
                      setError((err as Error).message);
                    }
                  }}
                >
                  {t("Add")}
                </Button>
              </div>
            )}
            {f.shopId && (
              <label className="flex items-center gap-3 rounded-xl border border-line bg-surface px-3 py-2.5 text-[15px]">
                <input type="checkbox" checked={f.onCredit} onChange={(e) => set("onCredit", e.target.checked)} className="h-5 w-5 accent-[var(--color-brand)]" />
                <span>
                  <span className="font-medium">{t("Bought on credit (pay later)")}</span>
                  <span className="block text-xs text-ink-soft">{t("Adds to what you owe this shop. Record payments on the shop's page.")}</span>
                </span>
              </label>
            )}
          </div>
        )}

        {v2 && (
          <div>
            {!showQty ? (
              <button type="button" onClick={() => setShowQty(true)} className="text-sm font-medium text-brand">
                {t("+ Quantity × rate (e.g. 50 bags × ₹380)")}
              </button>
            ) : (
              <div className="rounded-xl border border-line bg-surface p-3">
                <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">{t("Quantity × rate")}</span>
                <div className="grid grid-cols-[1fr_1fr_1.2fr] gap-2">
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    aria-label={t("Quantity")}
                    placeholder={t("Qty")}
                    value={f.quantity}
                    onChange={(e) => {
                      set("quantity", e.target.value);
                      const prod = Number(e.target.value) * Number(f.rate);
                      if (prod > 0) set("amount", String(Math.round(prod * 100) / 100));
                    }}
                  />
                  <Input list="unit-list" aria-label={t("Unit")} placeholder={t("Unit")} value={f.unit} onChange={(e) => set("unit", e.target.value)} />
                  <Input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="any"
                    aria-label={t("Rate (₹ per unit)")}
                    placeholder={t("₹ rate")}
                    value={f.rate}
                    onChange={(e) => {
                      set("rate", e.target.value);
                      const prod = Number(f.quantity) * Number(e.target.value);
                      if (prod > 0) set("amount", String(Math.round(prod * 100) / 100));
                    }}
                  />
                </div>
                <datalist id="unit-list">
                  {UNITS.map((u) => (
                    <option key={u} value={u} />
                  ))}
                </datalist>
                <p className="mt-1.5 text-xs text-ink-soft">{t("The amount above is filled in for you. Change it if transport or loading was extra.")}</p>
              </div>
            )}
          </div>
        )}

        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">{t("Type")}</span>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(ENTRY_TYPE_LABEL) as EntryType[])
              .filter((et) => (f.contractorId ? et !== "expense" : true))
              .map((et) => (
                <Chip key={et} active={f.entryType === et} onClick={() => set("entryType", et)}>
                  {t(ENTRY_TYPE_LABEL[et])}
                </Chip>
              ))}
          </div>
        </div>

        {!(f.onCredit && f.shopId && !f.contractorId) && (
        <div>
          <span className={cx("mb-1.5 block text-[13px] font-medium", missing.has("paymentMode") ? "text-amber-700 dark:text-amber-400" : "text-ink-soft")}>
            {t("Payment mode")}
          </span>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(PAYMENT_MODE_LABEL) as PaymentMode[]).map((m) => (
              <Chip key={m} active={f.paymentMode === m} invalid={missing.has("paymentMode")} onClick={() => set("paymentMode", f.paymentMode === m ? "" : m)}>
                {t(PAYMENT_MODE_LABEL[m])}
              </Chip>
            ))}
          </div>
        </div>
        )}

        {!f.contractorId && !f.shopId && (
          <Field label={t("Paid to (shop or person)")}>
            <Input list="paid-to-list" value={f.paidTo} onChange={(e) => set("paidTo", e.target.value)} placeholder={t("e.g. Lakshmi Cement Traders")} autoComplete="off" />
            <datalist id="paid-to-list">
              {paidToOptions.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </Field>
        )}

        {people.length > 1 && (
          <Field label={t("Money given by")}>
            <Select value={f.paidBy} onChange={(e) => set("paidBy", e.target.value)}>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.id === user.id ? t("{name} (you)", { name: p.name }) : p.name}
                </option>
              ))}
            </Select>
          </Field>
        )}

        {v2 && !existing && !f.contractorId && writableOtherHouses.length > 0 && (
          <div className="rounded-xl border border-line bg-surface p-3">
            <label className="flex items-center gap-3 text-[15px]">
              <input
                type="checkbox"
                checked={Boolean(split)}
                onChange={(e) => setSplit(e.target.checked ? { projectId: writableOtherHouses[0].project.id, percent: 50 } : null)}
                className="h-5 w-5 accent-[var(--color-brand)]"
              />
              <span className="font-medium">{t("Split this bill with another house")}</span>
            </label>
            {split && (
              <div className="mt-3 space-y-2">
                {writableOtherHouses.length > 1 && (
                  <Select value={split.projectId} onChange={(e) => setSplit({ ...split, projectId: e.target.value })}>
                    {writableOtherHouses.map((p) => (
                      <option key={p.project.id} value={p.project.id}>
                        {p.project.name}
                      </option>
                    ))}
                  </Select>
                )}
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  {[50, 60, 70].map((pc) => (
                    <Chip key={pc} active={split.percent === pc} onClick={() => setSplit({ ...split, percent: pc })}>
                      {pc} / {100 - pc}
                    </Chip>
                  ))}
                  <Input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={99}
                    aria-label={t("This house's share (%)")}
                    value={split.percent}
                    onChange={(e) => setSplit({ ...split, percent: Math.min(99, Math.max(1, Number(e.target.value) || 50)) })}
                    className="w-20"
                  />
                  <span className="text-ink-soft">%</span>
                </div>
                {amountNum > 0 && (
                  <p className="text-sm">
                    {t("{a} for {h1}, {b} for {h2}", {
                      a: formatINR(splitAmount(amountNum, split.percent)[0]),
                      h1: project.name,
                      b: formatINR(splitAmount(amountNum, split.percent)[1]),
                      h2: projects.find((p) => p.project.id === split.projectId)?.project.name ?? "",
                    })}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {v3 && phases.length > 0 && (
          <Field label={t("Construction phase")}>
            <Select value={f.phaseId} onChange={(e) => set("phaseId", e.target.value)}>
              <option value="">{t("By date: {phase}", { phase: t(phaseOnDate(phases, f.date || toIsoDate(new Date()))?.name ?? "") })}</option>
              {phases.map((p) => (
                <option key={p.id} value={p.id}>
                  {t(p.name)}
                </option>
              ))}
            </Select>
          </Field>
        )}

        <Field label={t("Note")}>
          <Textarea rows={2} value={f.note} onChange={(e) => set("note", e.target.value)} placeholder={t("Anything to remember")} />
        </Field>

        <div>
          <span className="mb-1.5 block text-[13px] font-medium text-ink-soft">{t("Bill / receipt photos")}</span>
          <AttachmentList attachments={attachments} canDelete={!readOnly} onDeleted={(a) => setAttachments((x) => x.filter((y) => y.id !== a.id))} />
          {files.length > 0 && (
            <ul className="mb-2 space-y-1 text-sm">
              {files.map((file, i) => (
                <li key={i} className="flex items-center justify-between rounded-lg bg-muted px-3 py-2">
                  <span className="truncate">{file.name}</span>
                  <button type="button" onClick={() => setFiles((x) => x.filter((_, j) => j !== i))} aria-label={t("Remove photo")}>
                    <Icon name="x" className="h-4 w-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
          {!readOnly && (
            <div className="flex gap-2">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-4 text-[15px] font-semibold hover:bg-muted">
                <Icon name="camera" /> {t("Camera")}
                <input type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => setFiles((x) => [...x, ...Array.from(e.target.files ?? [])])} />
              </label>
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-line bg-surface px-4 text-[15px] font-semibold hover:bg-muted">
                <Icon name="clip" /> {t("Gallery / PDF")}
                <input type="file" accept="image/*,application/pdf" multiple className="hidden" onChange={(e) => setFiles((x) => [...x, ...Array.from(e.target.files ?? [])])} />
              </label>
            </div>
          )}
        </div>
      </fieldset>

      {existing?.split_group && existing.split_total && (
        <p className="mt-4 text-sm text-ink-soft">{t("Part of a split bill: total {amount}", { amount: formatINR(existing.split_total) })}</p>
      )}
      {existing && (
        <p className="mt-4 text-xs text-ink-faint">
          {t("Added by {name} on {when}", { name: t(store.nameOf(existing.created_by)), when: new Date(existing.created_at).toLocaleString("en-IN") })}
          {existing.updated_by && t(" · edited by {name} on {when}", { name: t(store.nameOf(existing.updated_by)), when: new Date(existing.updated_at).toLocaleString("en-IN") })}
        </p>
      )}

      {error && <p className="mt-4 text-sm font-medium text-red-600">{error}</p>}

      {!readOnly && (
        <div className="sticky bottom-0 -mx-4 mt-6 space-y-2 border-t border-line bg-page/95 px-4 pb-[calc(env(safe-area-inset-bottom)+12px)] pt-3 backdrop-blur">
          <div className="flex gap-2">
            <Button className="flex-1 min-h-12 text-base" disabled={busy} onClick={() => submit(false)}>
              {busy ? t("Saving…") : t("Save")}
            </Button>
            {!existing && (
              <Button variant="secondary" className="min-h-12" disabled={busy} onClick={() => submit(true)}>
                {t("Save + add another")}
              </Button>
            )}
          </div>
          {existing && !existing.deleted_at && (
            <Button variant="danger" className="w-full" disabled={busy} onClick={remove}>
              <Icon name="trash" className="h-4 w-4" /> {t("Delete entry")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function AttachmentList({ attachments, canDelete, onDeleted }: { attachments: Attachment[]; canDelete: boolean; onDeleted: (a: Attachment) => void }) {
  const { t } = useI18n();
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const out: Record<string, string> = {};
      for (const a of attachments) {
        try {
          out[a.id] = await signedUrl(a.storage_path);
        } catch {
          /* ignore */
        }
      }
      if (!cancelled) setUrls(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [attachments]);

  if (!attachments.length) return null;
  return (
    <div className="mb-2 grid grid-cols-3 gap-2">
      {attachments.map((a) => (
        <div key={a.id} className="relative overflow-hidden rounded-xl border border-line bg-muted">
          <a href={urls[a.id]} target="_blank" rel="noreferrer" className="block aspect-square">
            {a.mime_type?.startsWith("image/") && urls[a.id] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={urls[a.id]} alt={a.file_name ?? "receipt"} className="h-full w-full object-cover" />
            ) : (
              <span className="flex h-full items-center justify-center p-2 text-center text-xs">{a.file_name ?? "file"}</span>
            )}
          </a>
          {canDelete && (
            <button
              type="button"
              aria-label={t("Delete photo")}
              onClick={async () => {
                if (!confirm(t("Delete this photo?"))) return;
                await deleteAttachment(a);
                onDeleted(a);
              }}
              className="absolute right-1 top-1 rounded-full bg-black/60 p-1 text-white"
            >
              <Icon name="x" className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
