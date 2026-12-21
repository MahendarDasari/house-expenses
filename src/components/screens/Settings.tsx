"use client";
import { useState } from "react";
import { inviteMember, removeMember, restoreExpense, updateMyName, updateProject, upsertCategory } from "@/lib/data";
import { formatDate } from "@/lib/format";
import { downloadXlsx, EXPENSE_HEADERS, expenseRows } from "@/lib/export";
import { live } from "@/lib/totals";
import { supabase } from "@/lib/supabase";
import type { Category } from "@/lib/types";
import { useStore } from "../store";
import { Badge, Button, Card, Field, Header, Icon, Input, Money, SectionTitle, Select } from "../ui";

export function Settings() {
  const store = useStore();
  const { project, isOwner, user, profiles, expenses, categories, contractors } = store;
  const me = profiles.find((p) => p.id === user.id);

  return (
    <div>
      <Header title="Settings" />
      <MyName initial={me?.display_name ?? ""} />
      {isOwner && <HouseAndBudget />}
      {isOwner && <CategoryManager />}
      <MembersSection />
      {isOwner && <RecentlyDeleted />}

      <SectionTitle>Your data</SectionTitle>
      <Card className="space-y-2">
        <p className="text-sm text-ink-soft">Download every entry ({live(expenses).length}) as an Excel file to keep your own copy.</p>
        <Button
          variant="secondary"
          className="w-full"
          onClick={() =>
            downloadXlsx(
              `${project.name.replace(/\W+/g, "-").toLowerCase()}-all-entries-${new Date().toISOString().slice(0, 10)}.xlsx`,
              EXPENSE_HEADERS,
              expenseRows(live(expenses), { categories, contractors, profiles }),
            )
          }
        >
          <Icon name="download" /> Export all to Excel
        </Button>
      </Card>

      <div className="mt-8 text-center">
        <p className="text-sm text-ink-soft">Signed in as {user.email}</p>
        <Button variant="ghost" className="mt-1" onClick={() => supabase().auth.signOut()}>
          Sign out
        </Button>
      </div>
    </div>
  );
}

function MyName({ initial }: { initial: string }) {
  const { reload, toast } = useStore();
  const [name, setName] = useState(initial);
  return (
    <>
      <SectionTitle>Your name</SectionTitle>
      <Card>
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            await updateMyName(name.trim());
            await reload();
            toast("Name saved");
          }}
        >
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="How others see you" />
          <Button type="submit" variant="secondary" disabled={!name.trim() || name === initial}>
            Save
          </Button>
        </form>
      </Card>
    </>
  );
}

function HouseAndBudget() {
  const { project, reload, toast } = useStore();
  const [name, setName] = useState(project.name);
  const [budget, setBudget] = useState(project.total_budget ? String(project.total_budget) : "");
  const changed = name !== project.name || (budget || null) !== (project.total_budget ? String(project.total_budget) : null);
  return (
    <>
      <SectionTitle>House and budget</SectionTitle>
      <Card>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            await updateProject(project.id, { name: name.trim() || project.name, total_budget: budget ? Number(budget) : null });
            await reload();
            toast("Saved");
          }}
        >
          <Field label="House name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Total budget (₹)" hint={budget ? <Money value={Number(budget)} /> : "Leave empty if not decided yet."}>
            <Input type="number" inputMode="numeric" min={0} value={budget} onChange={(e) => setBudget(e.target.value)} />
          </Field>
          <Button type="submit" className="w-full" disabled={!changed}>
            Save
          </Button>
        </form>
      </Card>
    </>
  );
}

function CategoryManager() {
  const { project, categories, expenses, reload, toast } = useStore();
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
      <SectionTitle>Categories</SectionTitle>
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
                    Save
                  </Button>
                </form>
              ) : (
                <>
                  <div className="min-w-0 flex-1">
                    <span className={c.is_hidden ? "text-ink-faint line-through" : "font-medium"}>{c.name}</span>
                    <span className="ml-2 text-xs text-ink-faint">{usage(c.id)} entries</span>
                  </div>
                  <IconBtn label="Move up" icon="up" disabled={i === 0} onClick={() => move(c, -1)} />
                  <IconBtn label="Move down" icon="down" disabled={i === sorted.length - 1} onClick={() => move(c, 1)} />
                  <IconBtn
                    label="Rename"
                    icon="edit"
                    onClick={() => {
                      setEditing(c.id);
                      setEditName(c.name);
                    }}
                  />
                  <IconBtn
                    label={c.is_hidden ? "Show" : "Hide"}
                    icon={c.is_hidden ? "eye" : "eyeoff"}
                    onClick={async () => {
                      await upsertCategory(project.id, { ...c, is_hidden: !c.is_hidden });
                      await reload();
                      toast(c.is_hidden ? `${c.name} is back in the list` : `${c.name} hidden; its entries are kept`);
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
            toast("Category added");
          }}
        >
          <Input value={newName} onChange={(e) => setNewName(e.target.value)} placeholder="New category, e.g. Welder" />
          <Button type="submit" disabled={!newName.trim()}>
            Add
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
  const roleLabel = { owner: "Owner", member: "Can add entries", viewer: "View only" } as const;

  return (
    <>
      <SectionTitle>Family members</SectionTitle>
      <Card className="p-0">
        <ul className="divide-y divide-line">
          {members.map((m) => {
            const p = profiles.find((x) => x.id === m.user_id);
            return (
              <li key={m.id} className="flex items-center gap-2 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">
                    {p?.display_name ?? m.invited_email}
                    {m.user_id === user.id && " (you)"}
                  </p>
                  <p className="truncate text-xs text-ink-soft">{p?.email ?? m.invited_email}</p>
                </div>
                {!m.user_id && <Badge tone="amber">Invited</Badge>}
                <Badge tone={m.role === "owner" ? "brand" : "neutral"}>{roleLabel[m.role]}</Badge>
                {isOwner && m.role !== "owner" && (
                  <IconBtn
                    label="Remove"
                    icon="trash"
                    onClick={async () => {
                      if (!confirm(`Remove ${p?.display_name ?? m.invited_email}? Their past entries stay.`)) return;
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
                toast("Invited. Ask them to open the app and sign in with that email.");
              } catch (err) {
                const msg = (err as Error).message;
                setError(msg.includes("duplicate") ? "That email is already invited." : msg);
              }
            }}
          >
            <p className="text-sm text-ink-soft">Invite by email. They open the app link, sign in with that email (Google or email link), and see this house.</p>
            <div className="flex gap-2">
              <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="cousin@gmail.com" />
              <Select value={role} onChange={(e) => setRole(e.target.value as "member" | "viewer")} className="w-auto">
                <option value="member">Can add</option>
                <option value="viewer">View only</option>
              </Select>
            </div>
            <Button type="submit" className="w-full">
              Invite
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
  const [cutoff] = useState(() => Date.now() - 30 * 24 * 3600 * 1000);
  const deleted = expenses.filter((e) => e.deleted_at && new Date(e.deleted_at).getTime() > cutoff);
  if (!deleted.length) return null;
  return (
    <>
      <SectionTitle>Recently deleted (30 days)</SectionTitle>
      <Card className="p-0">
        <ul className="divide-y divide-line">
          {deleted.map((e) => (
            <li key={e.id} className="flex items-center gap-2 px-4 py-2.5">
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium">
                  {categories.find((c) => c.id === e.category_id)?.name} · <Money value={e.amount} />
                </p>
                <p className="text-xs text-ink-soft">{formatDate(e.expense_date)}</p>
              </div>
              <Button
                variant="secondary"
                onClick={async () => {
                  await restoreExpense(e.id);
                  await reload();
                  toast("Restored");
                }}
              >
                Restore
              </Button>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}
