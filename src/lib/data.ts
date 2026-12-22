import { supabase } from "./supabase";
import { compressImage } from "./image";
import type { Attachment, Category, Contractor, ContractorStage, Expense, Member, Phase, Profile, Project, Shop, ShopPayment, StockCount } from "./types";

export interface ProjectData {
  project: Project;
  members: Member[];
  profiles: Profile[];
  categories: Category[];
  contractors: Contractor[];
  expenses: Expense[];
  shops: Shop[];
  shopPayments: ShopPayment[];
  stages: ContractorStage[];
  /** False until supabase/migrations/002_site_features.sql has been run; new features stay hidden. */
  v2: boolean;
  phases: Phase[];
  stockCounts: StockCount[];
  /** False until supabase/migrations/003_dashboard.sql has been run. */
  v3: boolean;
}

/** Columns added by update 2. Left out of writes until the database has them. */
const V2_EXPENSE_KEYS = ["shop_id", "on_credit", "quantity", "unit", "rate", "split_group", "split_total"] as const;
/** Columns added by update 3. */
const V3_EXPENSE_KEYS = ["phase_id"] as const;
const V2_CONTRACTOR_KEYS = ["rate_type", "rate", "quantity", "unit"] as const;

function stripKeys<T extends object>(o: T, keys: readonly string[]): T {
  const c = { ...o } as Record<string, unknown>;
  for (const k of keys) delete c[k];
  return c as T;
}

/** Reads a table added by a later database update; reports whether it exists. */
async function optionalTable<T>(q: PromiseLike<{ data: T[] | null; error: { message: string; code?: string } | null }>): Promise<{ rows: T[]; ok: boolean }> {
  const res = await q;
  if (res.error) {
    const missing = res.error.code === "42P01" || res.error.code === "PGRST205" || /does not exist|could not find the table/i.test(res.error.message);
    if (missing) return { rows: [], ok: false };
    throw new Error(res.error.message);
  }
  return { rows: res.data ?? [], ok: true };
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
    out.push(
      ...rows.map((r) => ({
        ...r,
        amount: Number(r.amount),
        quantity: num(r.quantity),
        rate: num(r.rate),
        split_total: num(r.split_total),
      })),
    );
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
  const [project, members, categories, contractors, expenses, shops, shopPayments, stages, phases, stockCounts] = await Promise.all([
    db.from("projects").select("*").eq("id", projectId).single().then(check),
    db.from("project_members").select("*").eq("project_id", projectId).order("created_at").then(check),
    db.from("categories").select("*").eq("project_id", projectId).order("sort_order").order("name").then(check),
    db.from("contractors").select("*").eq("project_id", projectId).order("name").then(check),
    fetchAllExpenses(projectId),
    optionalTable<Shop>(db.from("shops").select("*").eq("project_id", projectId).order("name")),
    optionalTable<ShopPayment>(db.from("shop_payments").select("*").eq("project_id", projectId).order("payment_date", { ascending: false })),
    optionalTable<ContractorStage>(db.from("contractor_stages").select("*").eq("project_id", projectId).order("sort_order")),
    optionalTable<Phase>(db.from("phases").select("*").eq("project_id", projectId).order("sort_order")),
    optionalTable<StockCount>(db.from("stock_counts").select("*").eq("project_id", projectId).order("created_at")),
  ]);
  const userIds = (members as Member[]).map((m) => m.user_id).filter(Boolean) as string[];
  const profiles = userIds.length
    ? (check(await db.from("profiles").select("*").in("id", userIds)) as Profile[])
    : [];
  return {
    project: {
      ...(project as Project),
      total_budget: num((project as Project).total_budget),
      built_up_area: num((project as Project).built_up_area),
    },
    members: members as Member[],
    profiles,
    categories: categories as Category[],
    contractors: (contractors as Contractor[]).map((c) => ({
      ...c,
      agreed_amount: Number(c.agreed_amount),
      revised_amount: num(c.revised_amount),
      rate: num(c.rate),
      quantity: num(c.quantity),
    })),
    expenses,
    shops: shops.rows.map((x) => ({ ...x, opening_due: Number(x.opening_due ?? 0) })),
    shopPayments: shopPayments.rows.map((x) => ({ ...x, amount: Number(x.amount) })),
    stages: stages.rows.map((x) => ({ ...x, amount: Number(x.amount) })),
    v2: shops.ok && shopPayments.ok && stages.ok,
    phases: phases.rows.map((x) => ({ ...x, share_pct: Number(x.share_pct), budget: num(x.budget) })),
    stockCounts: stockCounts.rows.map((x) => ({ ...x, quantity_left: Number(x.quantity_left) })),
    v3: phases.ok && stockCounts.ok,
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
> &
  Partial<Pick<Expense, (typeof V2_EXPENSE_KEYS)[number] | (typeof V3_EXPENSE_KEYS)[number]>>;

export async function saveExpense(projectId: string, input: ExpenseInput, id?: string, v2 = true, v3 = true): Promise<Expense> {
  const db = supabase();
  if (!v2) input = stripKeys(input, V2_EXPENSE_KEYS);
  if (!v3) input = stripKeys(input, V3_EXPENSE_KEYS);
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

export async function updateProject(id: string, patch: Partial<Pick<Project, "name" | "total_budget" | "start_date" | "built_up_area">>): Promise<void> {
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
  v2 = true,
): Promise<Contractor> {
  const db = supabase();
  const { id, ...all } = c;
  const rest = v2 ? all : stripKeys(all, V2_CONTRACTOR_KEYS);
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

// ---- update 2: shops, shop payments, stages, split bills ----

export async function saveShop(projectId: string, shop: Partial<Shop> & { name: string }): Promise<Shop> {
  const db = supabase();
  const { id, ...rest } = shop;
  delete (rest as Partial<Shop>).project_id;
  const res = id
    ? await db.from("shops").update(rest).eq("id", id).select().single()
    : await db.from("shops").insert({ ...rest, project_id: projectId }).select().single();
  return check(res) as Shop;
}

export async function saveShopPayment(
  projectId: string,
  p: Pick<ShopPayment, "shop_id" | "payment_date" | "amount" | "payment_mode" | "paid_by_user_id" | "note">,
): Promise<void> {
  const { data: auth } = await supabase().auth.getUser();
  check(await supabase().from("shop_payments").insert({ ...p, project_id: projectId, created_by: auth.user?.id }).select());
}

export async function deleteShopPayment(id: string): Promise<void> {
  check(await supabase().from("shop_payments").delete().eq("id", id).select());
}

export async function saveStage(projectId: string, s: Partial<ContractorStage> & { contractor_id: string; name: string; amount: number }): Promise<void> {
  const db = supabase();
  const { id, ...rest } = s;
  delete (rest as Partial<ContractorStage>).project_id;
  check(id ? await db.from("contractor_stages").update(rest).eq("id", id).select() : await db.from("contractor_stages").insert({ ...rest, project_id: projectId }).select());
}

export async function deleteStage(id: string): Promise<void> {
  check(await supabase().from("contractor_stages").delete().eq("id", id).select());
}

export async function loadCategoriesFor(projectId: string): Promise<Category[]> {
  return check(await supabase().from("categories").select("*").eq("project_id", projectId).order("sort_order")) as Category[];
}

/** Picks the matching category in another house by name, falling back to Miscellaneous. */
export function matchCategoryByName(name: string, categories: Category[]): Category | undefined {
  const n = name.trim().toLowerCase();
  return (
    categories.find((c) => c.name.trim().toLowerCase() === n) ??
    categories.find((c) => c.name.toLowerCase() === "miscellaneous") ??
    categories[0]
  );
}

// ---- update 3: phases and stock counts ----

export type PhaseInput = Omit<Phase, "id" | "project_id">;

/** Creates or updates every phase in one request, matched on (project, kind). */
export async function savePhases(projectId: string, phases: PhaseInput[]): Promise<void> {
  check(
    await supabase()
      .from("phases")
      .upsert(phases.map((p) => ({ ...p, project_id: projectId })), { onConflict: "project_id,kind" })
      .select(),
  );
}

export async function setPhaseDone(id: string, doneOn: string | null): Promise<void> {
  check(await supabase().from("phases").update({ done_on: doneOn }).eq("id", id).select());
}

export async function saveStockCount(projectId: string, c: Pick<StockCount, "category_id" | "unit" | "quantity_left" | "count_date">): Promise<void> {
  const { data: auth } = await supabase().auth.getUser();
  check(await supabase().from("stock_counts").insert({ ...c, project_id: projectId, created_by: auth.user?.id }).select());
}
