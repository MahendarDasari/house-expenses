"use client";
import { formatDate } from "@/lib/format";
import type { Expense } from "@/lib/types";
import { useStore } from "../store";
import { go } from "../router";
import { Badge, Icon, Money } from "../ui";
import { useI18n } from "@/lib/i18n";

export function EntryRow({ e, showDate, attachments = 0 }: { e: Expense; showDate?: boolean; attachments?: number }) {
  const { categories, contractors, nameOf } = useStore();
  const { t, locale } = useI18n();
  const cat = t(categories.find((c) => c.id === e.category_id)?.name ?? "—");
  const con = e.contractor_id ? contractors.find((c) => c.id === e.contractor_id)?.name : undefined;
  const qty = e.quantity ? `${e.quantity} ${e.unit ?? ""} × ₹${Number(e.rate ?? 0).toLocaleString("en-IN")}` : null;
  const who = [con ?? e.paid_to, qty].filter(Boolean).join(" · ") || e.note || "";
  const payer = nameOf(e.paid_by_user_id);
  return (
    <button
      onClick={() => go(`/entry/${e.id}`)}
      className="flex w-full items-center gap-3 border-b border-line px-4 py-3 text-left last:border-b-0 hover:bg-muted"
    >
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className="truncate font-semibold">{cat}</span>
          {e.entry_type === "advance" && <Badge tone="brand">{t("Advance")}</Badge>}
          {e.entry_type === "final" && <Badge tone="green">{t("Final")}</Badge>}
          {e.on_credit && <Badge tone="amber">{t("Credit")}</Badge>}
          {e.split_group && <Badge>{t("Split")}</Badge>}
          {attachments > 0 && <Icon name="clip" className="h-3.5 w-3.5 shrink-0 text-ink-soft" />}
        </div>
        <p className="truncate text-[13px] text-ink-soft">
          {[showDate ? formatDate(e.expense_date, locale) : null, who, payer ? t("by {name}", { name: t(payer) }) : null].filter(Boolean).join(" · ")}
        </p>
      </div>
      <Money value={e.amount} className="shrink-0 text-[17px] font-bold" />
    </button>
  );
}
