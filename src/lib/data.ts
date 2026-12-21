import { supabase } from "./supabase";
import { compressImage } from "./image";
import type { Attachment, Category, Contractor, Expense, Member, Profile, Project } from "./types";

export interface ProjectData {
  project: Project;
  members: Member[];
  profiles: Profile[];
  categories: Category[];
  contractors: Contractor[];
  expenses: Expense[];
}

function check<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

/** All expenses for a project, paging past Supabase's 1,000-row response cap. */
async function fetchAllExpenses(projectId: string): Promise<Expense[]> {
  const page = 1000;
  const out: Expense[] = [];
  for (let from = 0; ; from += page) {
    const rows = check(
      await supabase()
        .from("expenses")
        .select("*")
        .eq("project_id", projectId)
        .order("expense_date", { ascending: false })
        .order("created_at", { ascending: false })
        .range(from, from + page - 1),
    ) as Expense[];
    out.push(...rows.map((r) => ({ ...r, amount: Number(r.amount) })));
    if (rows.length < page) break;
  }
  return out;
}

export async function loadMyProjects(): Promise<{ project: Project; role: Member["role"] }[]> {
  await supabase().rpc("claim_invites");
  const { data: auth } = await supabase().auth.getUser();
  const uid = auth.user?.id;
  if (!uid) return [];
  const rows = check(
    await supabase().from("project_members").select("role, projects(*)").eq("user_id", uid),
  ) as unknown as { role: Member["role"]; projects: Project }[];
  return rows
    .filter((r) => r.projects)
    .map((r) => ({ role: r.role, project: { ...r.projects, total_budget: num(r.projects.total_budget) } }));
}

export async function loadProjectData(projectId: string): Promise<ProjectData> {
  const db = supabase();
  const [project, members, categories, contractors, expenses] = await Promise.all([
    db.from("projects").select("*").eq("id", projectId).single().then(check),
    db.from("project_members").select("*").eq("project_id", projectId).order("created_at").then(check),
    db.from("categories").select("*").eq("project_id", projectId).order("sort_order").order("name").then(check),
    db.from("contractors").select("*").eq("project_id", projectId).order("name").then(check),
    fetchAllExpenses(projectId),
  ]);
  const userIds = (members as Member[]).map((m) => m.user_id).filter(Boolean) as string[];
  const profiles = userIds.length
    ? (check(await db.from("profiles").select("*").in("id", userIds)) as Profile[])
    : [];
  return {
    project: { ...(project as Project), total_budget: num((project as Project).total_budget) },
    members: members as Member[],
    profiles,
    categories: categories as Category[],
    contractors: (contractors as Contractor[]).map((c) => ({
      ...c,
      agreed_amount: Number(c.agreed_amount),
      revised_amount: num(c.revised_amount),
    })),
    expenses,
  };
}

export async function createProject(name: string, budget: number | null): Promise<string> {
  return check(await supabase().rpc("create_project", { p_name: name, p_budget: budget })) as string;
}

export type ExpenseInput = Pick<
  Expense,
  | "expense_date"
  | "amount"
  | "category_id"
  | "contractor_id"
  | "entry_type"
  | "paid_to"
  | "payment_mode"
  | "paid_by_user_id"
  | "note"
  | "voice_transcript"
>;

export async function saveExpense(projectId: string, input: ExpenseInput, id?: string): Promise<Expense> {
  const db = supabase();
  if (id) {
    return check(await db.from("expenses").update(input).eq("id", id).select().single()) as Expense;
  }
  const { data: auth } = await db.auth.getUser();
  return check(
    await db
      .from("expenses")
      .insert({ ...input, project_id: projectId, created_by: auth.user?.id })
      .select()
      .single(),
  ) as Expense;
}

export async function softDeleteExpense(id: string): Promise<void> {
  check(await supabase().from("expenses").update({ deleted_at: new Date().toISOString() }).eq("id", id).select());
}

export async function restoreExpense(id: string): Promise<void> {
  check(await supabase().from("expenses").update({ deleted_at: null }).eq("id", id).select());
}

export async function listAttachments(expenseId: string): Promise<Attachment[]> {
  return check(await supabase().from("attachments").select("*").eq("expense_id", expenseId).order("created_at")) as Attachment[];
}

export async function attachmentCounts(projectId: string): Promise<Map<string, number>> {
  const rows = check(await supabase().from("attachments").select("expense_id").eq("project_id", projectId)) as {
    expense_id: string;
  }[];
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.expense_id, (m.get(r.expense_id) ?? 0) + 1);
  return m;
}

/** Uploads with a few retries; the expense itself is already saved, so a failed photo never loses it. */
export async function uploadAttachment(projectId: string, expenseId: string, file: File): Promise<void> {
  const db = supabase();
  const blob = await compressImage(file);
  const isJpeg = blob !== file;
  const ext = isJpeg ? "jpg" : (file.name.split(".").pop() || "bin").toLowerCase();
  const path = `${projectId}/${expenseId}/${crypto.randomUUID()}.${ext}`;
  const contentType = isJpeg ? "image/jpeg" : file.type || "application/octet-stream";

  let lastError: unknown;
  for (let attempt = 0; attempt < 3; attempt++) {
    const { error } = await db.storage.from("receipts").upload(path, blob, { contentType, upsert: false });
    if (!error) {
      lastError = undefined;
      break;
    }
    lastError = error;
    await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
  }
  if (lastError) throw new Error(`Photo upload failed: ${(lastError as Error).message}`);

  const { data: auth } = await db.auth.getUser();
  check(
    await db.from("attachments").insert({
      expense_id: expenseId,
      project_id: projectId,
      storage_path: path,
      file_name: file.name,
      mime_type: contentType,
      size_bytes: blob.size,
      uploaded_by: auth.user?.id,
    }).select(),
  );
}

export async function signedUrl(path: string): Promise<string> {
  const res = check(await supabase().storage.from("receipts").createSignedUrl(path, 3600)) as { signedUrl: string };
  return res.signedUrl;
}

export async function deleteAttachment(a: Attachment): Promise<void> {
  await supabase().storage.from("receipts").remove([a.storage_path]);
  check(await supabase().from("attachments").delete().eq("id", a.id).select());
}

// ---- owner-only admin ----

export async function updateProject(id: string, patch: Partial<Pick<Project, "name" | "total_budget">>): Promise<void> {
  check(await supabase().from("projects").update(patch).eq("id", id).select());
}

export async function upsertCategory(projectId: string, c: Partial<Category> & { name: string }): Promise<void> {
  const db = supabase();
  if (c.id) {
    check(await db.from("categories").update({ name: c.name, sort_order: c.sort_order, is_hidden: c.is_hidden }).eq("id", c.id).select());
  } else {
    check(await db.from("categories").insert({ project_id: projectId, name: c.name, sort_order: c.sort_order ?? 999 }).select());
  }
}

export async function saveContractor(
  projectId: string,
  c: Omit<Contractor, "id" | "project_id"> & { id?: string },
): Promise<Contractor> {
  const db = supabase();
  const { id, ...rest } = c;
  const res = id
    ? await db.from("contractors").update(rest).eq("id", id).select().single()
    : await db.from("contractors").insert({ ...rest, project_id: projectId }).select().single();
  return check(res) as Contractor;
}

export async function inviteMember(projectId: string, email: string, role: "member" | "viewer"): Promise<void> {
  check(
    await supabase()
      .from("project_members")
      .insert({ project_id: projectId, invited_email: email.trim().toLowerCase(), role })
      .select(),
  );
}

export async function removeMember(memberId: string): Promise<void> {
  check(await supabase().from("project_members").delete().eq("id", memberId).select());
}

export async function updateMyName(name: string): Promise<void> {
  const { data: auth } = await supabase().auth.getUser();
  if (!auth.user) return;
  check(await supabase().from("profiles").update({ display_name: name }).eq("id", auth.user.id).select());
}
