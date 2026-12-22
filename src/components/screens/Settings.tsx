"use client";
import { useState } from "react";
import { createProject, inviteMember, removeMember, restoreExpense, updateMyName, updateProject, upsertCategory } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { downloadXlsx, EXPENSE_HEADERS, expenseRows } from "@/lib/export";
import { live } from "@/lib/totals";
import { supabase } from "@/lib/supabase";
import type { Category } from "@/lib/types";
import { useStore } from "../store";
import { back } from "../router";
import { Badge, Button, Card, Field, Header, Icon, Input, Money, SectionTitle, Select } from "../ui";
import { LanguageSwitch, useI18n } from "@/lib/i18n";
import { InstallCard } from "../InstallApp";
import { DashboardUpdateNotice } from "./DashboardUpdateNotice";

export function Settings() {
  const store = useStore();
  const { project, isOwner, user, profiles, expenses, categories, contractors, shops, v2, v3 } = store;
  const me = profiles.find((p) => p.id === user.id);
  const { t } = useI18n();

  return (
    <div>
      <Header title={t("Settings")} onBack={() => back("/")} />
      {isOwner && !v2 && (
        <div className="mb-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
          <p className="font-semibold">{t("One-time database update needed")}</p>
          <p className="mt-1">{t("Shop credit, stage payments, quantity × rate and split bills appear after you run supabase/migrations/002_site_features.sql in Supabase (SQL Editor → New query → paste → Run). Everything else keeps working.")}</p>
        </div>
      )}
      {isOwner && !v3 && <DashboardUpdateNotice />}
      <SectionTitle>{t("Language")}</SectionTitle>
      <LanguageSwitch />
      <InstallCard />
      <Houses />
      <MyName initial={me?.display_name ?? ""} />
      {isOwner && <HouseAndBudget />}
      {isOwner && <CategoryManager />}
      <MembersSection />
      <PasswordSection />
      {isOwner && <RecentlyDeleted />}

      <SectionTitle>{t("Your data")}</SectionTitle>
      <Card className="space-y-2">
        <p className="text-sm text-ink-soft">{t("Download every entry ({n}) as an Excel file to keep your own copy.", { n: live(expenses).length })}</p>
        <Button
          variant="secondary"
          className="w-full"
          onClick={() =>
            downloadXlsx(
              `${project.name.replace(/\W+/g, "-").toLowerCase()}-all-entries-${new Date().toISOString().slice(0, 10)}.xlsx`,
              EXPENSE_HEADERS,
              expenseRows(live(expenses), { categories, contractors, profiles, shops }),
            )
          }
        >
          <Icon name="download" /> {t("Export all to Excel")}
        </Button>
      </Card>

      <div className="mt-8 text-center">
        <p className="text-sm text-ink-soft">{t("Signed in as {email}", { email: user.email ?? "" })}</p>
        <Button variant="ghost" className="mt-1" onClick={() => supabase().auth.signOut()}>
          {t("Sign out")}
        </Button>
      </div>
    </div>
  );
}

function MyName({ initial }: { initial: string }) {
  const { reload, toast } = useStore();
  const { t } = useI18n();
  const [name, setName] = useState(initial);
  return (
    <>
      <SectionTitle>{t("Your name")}</SectionTitle>
      <Card>
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            await updateMyName(name.trim());
            await reload();
            toast(t("Name saved"));
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("How others see you")} />
          <Button type="submit" variant="secondary" disabled={!name.trim() || name === initial}>
            {t("Save")}
          </Button>
        </form>
      </Card>
    </>
  );
}

function HouseAndBudget() {
  const { project, reload, toast } = useStore();
  const { t } = useI18n();
  const [name, setName] = useState(project.name);
  const [budget, setBudget] = useState(project.total_budget ? String(project.total_budget) : "");
  const changed = name !== project.name || (budget || null) !== (project.total_budget ? String(project.total_budget) : null);
  return (
    <>
      <SectionTitle>{t("House and budget")}</SectionTitle>
      <Card>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            await updateProject(project.id, { name: name.trim() || project.name, total_budget: budget ? Number(budget) : null });
            await reload();
            toast(t("Saved"));
          }}
        >
          <Field label={t("House name")}>
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t("Total budget (₹)")} hint={budget ? <Money value={Number(budget)} /> : t("Leave empty if not decided yet.")}>
            <Input type="number" inputMode="numeric" min={0} value={budget} onChange={(e) => setBudget(e.target.value)} />
          </Field>
          <Button type="submit" className="w-full" disabled={!changed}>
            {t("Save")}
          </Button>
        </form>
      </Card>
    </>
  );
}

function CategoryManager() {
  const { project, categories, expenses, reload, toast } = useStore();
  const { t } = useI18n();
  const [newName, setNewName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const sorted = [...categories].sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name));
  const usage = (id: string) => expenses.filter((e) => e.category_id === id && !e.deleted_at).length;

  async function move(c: Category, dir: -1 | 1) {
    const i = sorted.findIndex((x) => x.id === c.id);
    const j = i + dir;
    if (j < 0 || j >= sorted.length) return;
    const reordered = [...sorted];
    [reordered[i], reordered[j]] = [reordered[j], reordered[i]];
    await Promise.all(reordered.map((x, idx) => (x.sort_order === idx + 1 ? null : upsertCategory(project.id, { ...x, sort_order: idx + 1 }))));
    await reload();
  }

  return (
    <>
      <SectionTitle>{t("Categories")}</SectionTitle>
      <Card className="p-0">
        <ul className="divide-y divide-line">
          {sorted.map((c, i) => (
            <li key={c.id} className="flex items-center gap-2 px-3 py-2">
              {editing === c.id ? (
                <form
                  className="flex flex-1 gap-2"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!editName.trim()) return;
                    await upsertCategory(project.id, { ...c, name: editName.trim() });
                    setEditing(null);
                    await reload();
                  }}
                >
                  <Input autoFocus value={editName} onChange={(e) => setEditName(e.target.value)} />
                  <Button type="submit" variant="secondary">
                    {t("Save")}
                  </Button>
                </form>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <span className={c.is_hidden ? "text-ink-faint line-through" : "font-medium"}>{t(c.name)}</span>
                    <span className="ml-2 text-xs text-ink-faint">{t("{n} entries ", { n: usage(c.id) })}</span>
                  </div>
                  <IconBtn label={t("Move up")} icon="up" disabled={i === 0} onClick={() => move(c, -1)} />
                  <IconBtn label={t("Move down")} icon="down" disabled={i === sorted.length - 1} onClick={() => move(c, 1)} />
                  <IconBtn
                    label={t("Rename")}
                    icon="edit"
                    onClick={() => {
                      setEditing(c.id);
                      setEditName(c.name);
                    }}
                  />
                  <IconBtn
                    label={t(c.is_hidden ? "Show" : "Hide")}
                    icon={c.is_hidden ? "eye" : "eyeoff"}
                    onClick={async () => {
                      await upsertCategory(project.id, { ...c, is_hidden: !c.is_hidden });
                      await reload();
                      toast(t(c.is_hidden ? "{name} is back in the list" : "{name} hidden; its entries are kept", { name: t(c.name) }));
                    }}
                  />
                </>
              )}
            </li>
          ))}
        </ul>
        <form
          className="flex gap-2 border-t border-line p-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!newName.trim()) return;
            await upsertCategory(project.id, { name: newName.trim(), sort_order: sorted.length + 1 });
            setNewName("");
            await reload();
            toast(t("Category added"));
          }}
        >
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder={t("New category, e.g. Welder")} />
          <Button type="submit" disabled={!newName.trim()}>
            {t("Add")}
          </Button>
        </form>
      </Card>
    </>
  );
}

function IconBtn({ label, icon, onClick, disabled }: { label: string; icon: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button aria-label={label} title={label} disabled={disabled} onClick={onClick} className="rounded-lg p-2 text-ink-soft hover:bg-muted disabled:opacity-30">
      <Icon name={icon} className="h-4 w-4" />
    </button>
  );
}

function MembersSection() {
  const { project, members, profiles, isOwner, user, reload, toast } = useStore();
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"member" | "viewer">("member");
  const [error, setError] = useState<string | null>(null);
  const { t } = useI18n();
  const roleLabel = { owner: t("Owner"), member: t("Can add entries"), viewer: t("View only") };

  return (
    <>
      <SectionTitle>{t("Family members")}</SectionTitle>
      <Card className="p-0">
        <ul className="divide-y divide-line">
          {members.map((m) => {
            const p = profiles.find((x) => x.id === m.user_id);
            return (
              <li key={m.id} className="flex items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {p?.display_name ?? m.invited_email}
                    {m.user_id === user.id && ` (${t("You")})`}
                  </p>
                  <p className="truncate text-xs text-ink-soft">{p?.email ?? m.invited_email}</p>
                </div>
                {!m.user_id && <Badge tone="amber">{t("Invited")}</Badge>}
                <Badge tone={m.role === "owner" ? "brand" : "neutral"}>{roleLabel[m.role]}</Badge>
                {isOwner && m.role !== "owner" && (
                  <IconBtn
                    label={t("Remove")}
                    icon="trash"
                    onClick={async () => {
                      if (!confirm(t("Remove {name}? Their past entries stay.", { name: p?.display_name ?? m.invited_email ?? "" }))) return;
                      await removeMember(m.id);
                      await reload();
                    }}
                  />
                )}
              </li>
            );
          })}
        </ul>
        {isOwner && (
          <form
            className="space-y-2 border-t border-line p-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setError(null);
              try {
                await inviteMember(project.id, email, role);
                setEmail("");
                await reload();
                toast(t("Invited. Ask them to open the app and sign in with that email."));
              } catch (err) {
                const msg = (err as Error).message;
                setError(msg.includes("duplicate") ? t("That email is already invited.") : msg);
              }
            }}
          >
            <p className="text-sm text-ink-soft">{t("Invite by email. They open the app link, sign in with that email (Google or email link), and see this house.")}</p>
            <div className="flex gap-2">
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="cousin@gmail.com" />
              <Select value={role} onChange={(e) => setRole(e.target.value as "member" | "viewer")} className="w-auto">
                <option value="member">{t("Can add")}</option>
                <option value="viewer">{t("View only")}</option>
              </Select>
            </div>
            <Button type="submit" className="w-full">
              {t("Invite")}
            </Button>
            {error && <p className="text-sm text-red-600">{error}</p>}
          </form>
        )}
      </Card>
    </>
  );
}

function RecentlyDeleted() {
  const { expenses, categories, reload, toast } = useStore();
  const { t, locale } = useI18n();
  const [cutoff] = useState(() => Date.now() - 30 * 24 * 3600 * 1000);
  const deleted = expenses.filter((e) => e.deleted_at && new Date(e.deleted_at).getTime() > cutoff);
  if (!deleted.length) return null;
  return (
    <>
      <SectionTitle>{t("Recently deleted (30 days)")}</SectionTitle>
      <Card className="p-0">
        <ul className="divide-y divide-line">
          {deleted.map((e) => (
            <li key={e.id} className="flex items-center gap-2 px-4 py-2.5">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">
                  {t(categories.find((c) => c.id === e.category_id)?.name ?? "")} · <Money value={e.amount} />
                </p>
                <p className="text-xs text-ink-soft">{formatDate(e.expense_date, locale)}</p>
              </div>
              <Button
                variant="secondary"
                onClick={async () => {
                  await restoreExpense(e.id);
                  await reload();
                  toast(t("Restored"));
                }}
              >
                {t("Restore")}
              </Button>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

function Houses() {
  const { project, projects, switchProject, toast } = useStore();
  const { t } = useI18n();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");
  const [budget, setBudget] = useState("");
  const [busy, setBusy] = useState(false);
  const roleLabel = { owner: t("Owner"), member: t("Can add entries"), viewer: t("View only") };

  return (
    <>
      <SectionTitle>{t("Houses")}</SectionTitle>
      <Card className="p-0">
        <ul className="divide-y divide-line">
          {projects.map((p) => {
            const current = p.project.id === project.id;
            return (
              <li key={p.project.id} className="flex items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{current ? project.name : p.project.name}</p>
                  <p className="text-xs text-ink-soft">{roleLabel[p.role]}</p>
                </div>
                {current ? (
                  <Badge tone="brand">{t("Open now")}</Badge>
                ) : (
                  <Button variant="secondary" onClick={() => switchProject(p.project.id)}>
                    {t("Open")}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
        {adding ? (
          <form
            className="space-y-3 border-t border-line p-3"
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                const id = await createProject(name.trim(), budget ? Number(budget) : null);
                toast(t("{name} added", { name: name.trim() }));
                switchProject(id);
              } catch (err) {
                toast((err as Error).message);
                setBusy(false);
              }
            }}
          >
            <Field label={t("House name")}>
              <Input required autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={t("e.g. Second building")} />
            </Field>
            <Field label={t("Total budget (₹, optional)")}>
              <Input type="number" inputMode="numeric" min={0} value={budget} onChange={(e) => setBudget(e.target.value)} />
            </Field>
            <div className="flex gap-2">
              <Button type="submit" className="flex-1" disabled={busy || !name.trim()}>
                {busy ? t("Creating…") : t("Create house")}
              </Button>
              <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
                {t("Cancel")}
              </Button>
            </div>
            <p className="text-xs text-ink-soft">{t("Each house has its own budget, contractors, entries and members. Invite your cousin to each house they should see.")}</p>
          </form>
        ) : (
          <div className="border-t border-line p-3">
            <Button variant="secondary" className="w-full" onClick={() => setAdding(true)}>
              <Icon name="plus" /> {t("Add another house")}
            </Button>
          </div>
        )}
      </Card>
    </>
  );
}

function PasswordSection() {
  const { toast } = useStore();
  const { t } = useI18n();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <>
      <SectionTitle>{t("Password")}</SectionTitle>
      <Card>
        <form
          className="space-y-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            const { error } = await supabase().auth.updateUser({ password: pw });
            setBusy(false);
            if (error) toast(error.message);
            else {
              setPw("");
              toast(t("Password saved. Use it with your email next time."));
            }
          }}
        >
          <p className="text-sm text-ink-soft">{t("Set or change your password, so you can sign in with email and password on another phone.")}</p>
          <div className="flex gap-2">
            <Input type="password" autoComplete="new-password" minLength={6} required value={pw} onChange={(e) => setPw(e.target.value)} placeholder={t("New password (6+ characters)")} />
            <Button type="submit" variant="secondary" disabled={busy || pw.length < 6}>
              {t("Save")}
            </Button>
          </div>
        </form>
      </Card>
    </>
  );
}
