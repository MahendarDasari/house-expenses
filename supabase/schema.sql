-- Ghar Kharcha: house construction expense tracker
-- Run this once in Supabase: Dashboard > SQL Editor > New query > paste > Run.
-- It is safe to re-run: every object is created with "if not exists" or "or replace".

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  display_name text,
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  total_budget numeric(14, 2),
  currency text not null default 'INR',
  created_by uuid references auth.users (id),
  created_at timestamptz not null default now()
);

create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  user_id uuid references auth.users (id) on delete cascade,
  role text not null default 'member' check (role in ('owner', 'member', 'viewer')),
  invited_email text,
  joined_at timestamptz,
  created_at timestamptz not null default now(),
  unique (project_id, user_id),
  unique (project_id, invited_email)
);

create table if not exists public.categories (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null,
  sort_order int not null default 0,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.contractors (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  category_id uuid references public.categories (id) on delete set null,
  name text not null,
  phone text,
  work_description text,
  agreed_amount numeric(14, 2) not null default 0,
  revised_amount numeric(14, 2),
  start_date date,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  expense_date date not null default current_date,
  amount numeric(12, 2) not null check (amount > 0),
  category_id uuid not null references public.categories (id),
  contractor_id uuid references public.contractors (id) on delete set null,
  entry_type text not null default 'expense' check (entry_type in ('expense', 'advance', 'final')),
  paid_to text,
  payment_mode text check (payment_mode in ('cash', 'upi', 'bank', 'cheque')),
  paid_by_user_id uuid references auth.users (id),
  note text,
  voice_transcript text,
  created_by uuid references auth.users (id) default auth.uid(),
  updated_by uuid references auth.users (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index if not exists expenses_project_date_idx on public.expenses (project_id, expense_date desc);
create index if not exists expenses_project_category_idx on public.expenses (project_id, category_id);
create index if not exists expenses_contractor_idx on public.expenses (contractor_id);

create table if not exists public.attachments (
  id uuid primary key default gen_random_uuid(),
  expense_id uuid not null references public.expenses (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  storage_path text not null,
  file_name text,
  mime_type text,
  size_bytes int,
  uploaded_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now()
);

create index if not exists attachments_expense_idx on public.attachments (expense_id);

-- ---------------------------------------------------------------------------
-- Access helpers (security definer so policies don't recurse)
-- ---------------------------------------------------------------------------

create or replace function public.is_member(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from project_members
    where project_id = p_project and user_id = auth.uid()
  );
$$;

create or replace function public.can_write(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from project_members
    where project_id = p_project and user_id = auth.uid() and role in ('owner', 'member')
  );
$$;

create or replace function public.is_owner(p_project uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from project_members
    where project_id = p_project and user_id = auth.uid() and role = 'owner'
  );
$$;

-- ---------------------------------------------------------------------------
-- Profiles are created automatically at sign-up
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, display_name)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RPCs used by the app
-- ---------------------------------------------------------------------------

-- Creates a house project with the default categories; caller becomes owner.
create or replace function public.create_project(p_name text, p_budget numeric default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_email text;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  select email into v_email from auth.users where id = auth.uid();

  insert into profiles (id, email, display_name)
  values (auth.uid(), v_email, split_part(v_email, '@', 1))
  on conflict (id) do nothing;

  insert into projects (name, total_budget, created_by)
  values (coalesce(nullif(trim(p_name), ''), 'Our house'), p_budget, auth.uid())
  returning id into v_id;

  insert into project_members (project_id, user_id, role, invited_email, joined_at)
  values (v_id, auth.uid(), 'owner', lower(v_email), now());

  insert into categories (project_id, name, sort_order)
  select v_id, c.name, c.ord
  from unnest(array[
    'Mason', 'Plumber', 'Carpenter', 'Electrician', 'Painter', 'Steel', 'Cement',
    'Sand and bricks', 'Tiles', 'Transport', 'Miscellaneous'
  ]) with ordinality as c(name, ord);

  return v_id;
end;
$$;

-- Links any pending invitations for the signed-in user's email to their account.
create or replace function public.claim_invites()
returns int language plpgsql security definer set search_path = public as $$
declare
  v_email text;
  v_count int;
begin
  if auth.uid() is null then
    return 0;
  end if;
  select lower(email) into v_email from auth.users where id = auth.uid();

  insert into profiles (id, email, display_name)
  values (auth.uid(), v_email, split_part(v_email, '@', 1))
  on conflict (id) do nothing;

  update project_members m
  set user_id = auth.uid(), joined_at = now()
  where m.user_id is null
    and lower(m.invited_email) = v_email
    and not exists (
      select 1 from project_members x where x.project_id = m.project_id and x.user_id = auth.uid()
    );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- Keep updated_by / updated_at honest on edits.
create or replace function public.touch_expense()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  new.updated_by := auth.uid();
  new.created_by := old.created_by;
  new.created_at := old.created_at;
  return new;
end;
$$;

drop trigger if exists expenses_touch on public.expenses;
create trigger expenses_touch
  before update on public.expenses
  for each row execute function public.touch_expense();

-- Only the owner may restore (undelete) an entry or remove it for good.
create or replace function public.guard_expense_restore()
returns trigger language plpgsql as $$
begin
  if old.deleted_at is not null and new.deleted_at is null and not public.is_owner(old.project_id) then
    raise exception 'Only the owner can restore deleted entries';
  end if;
  return new;
end;
$$;

drop trigger if exists expenses_guard_restore on public.expenses;
create trigger expenses_guard_restore
  before update on public.expenses
  for each row execute function public.guard_expense_restore();

-- Daily-ish clean-up of entries deleted more than 30 days ago (called by the keep-alive job).
create or replace function public.purge_deleted_expenses()
returns int language plpgsql security definer set search_path = public as $$
declare v_count int;
begin
  delete from expenses where deleted_at < now() - interval '30 days';
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;
revoke execute on function public.purge_deleted_expenses() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.categories enable row level security;
alter table public.contractors enable row level security;
alter table public.expenses enable row level security;
alter table public.attachments enable row level security;

-- profiles: see yourself and people who share a project with you; edit only yourself.
drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated using (
  id = auth.uid()
  or exists (
    select 1 from project_members a
    join project_members b on a.project_id = b.project_id
    where a.user_id = auth.uid() and b.user_id = profiles.id
  )
);
drop policy if exists profiles_update on public.profiles;
create policy profiles_update on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- projects
drop policy if exists projects_select on public.projects;
create policy projects_select on public.projects for select to authenticated using (public.is_member(id));
drop policy if exists projects_update on public.projects;
create policy projects_update on public.projects for update to authenticated
  using (public.is_owner(id)) with check (public.is_owner(id));

-- project_members: members see the list; only the owner invites or removes.
drop policy if exists members_select on public.project_members;
create policy members_select on public.project_members for select to authenticated using (public.is_member(project_id));
drop policy if exists members_insert on public.project_members;
create policy members_insert on public.project_members for insert to authenticated
  with check (public.is_owner(project_id) and role <> 'owner');
drop policy if exists members_update on public.project_members;
create policy members_update on public.project_members for update to authenticated
  using (public.is_owner(project_id) and role <> 'owner') with check (public.is_owner(project_id) and role <> 'owner');
drop policy if exists members_delete on public.project_members;
create policy members_delete on public.project_members for delete to authenticated
  using (public.is_owner(project_id) and role <> 'owner');

-- categories: everyone reads, owner manages.
drop policy if exists categories_select on public.categories;
create policy categories_select on public.categories for select to authenticated using (public.is_member(project_id));
drop policy if exists categories_write on public.categories;
create policy categories_write on public.categories for all to authenticated
  using (public.is_owner(project_id)) with check (public.is_owner(project_id));

-- contractors: everyone reads, owner manages.
drop policy if exists contractors_select on public.contractors;
create policy contractors_select on public.contractors for select to authenticated using (public.is_member(project_id));
drop policy if exists contractors_write on public.contractors;
create policy contractors_write on public.contractors for all to authenticated
  using (public.is_owner(project_id)) with check (public.is_owner(project_id));

-- expenses: members read; owner/member add; edit own (owner edits any). Deletes are soft (an update).
drop policy if exists expenses_select on public.expenses;
create policy expenses_select on public.expenses for select to authenticated using (public.is_member(project_id));
drop policy if exists expenses_insert on public.expenses;
create policy expenses_insert on public.expenses for insert to authenticated
  with check (public.can_write(project_id) and created_by = auth.uid());
drop policy if exists expenses_update on public.expenses;
create policy expenses_update on public.expenses for update to authenticated
  using (public.is_owner(project_id) or (public.can_write(project_id) and created_by = auth.uid()))
  with check (public.can_write(project_id));
drop policy if exists expenses_delete on public.expenses;
create policy expenses_delete on public.expenses for delete to authenticated using (public.is_owner(project_id));

-- attachments
drop policy if exists attachments_select on public.attachments;
create policy attachments_select on public.attachments for select to authenticated using (public.is_member(project_id));
drop policy if exists attachments_insert on public.attachments;
create policy attachments_insert on public.attachments for insert to authenticated
  with check (public.can_write(project_id) and uploaded_by = auth.uid());
drop policy if exists attachments_delete on public.attachments;
create policy attachments_delete on public.attachments for delete to authenticated
  using (public.is_owner(project_id) or uploaded_by = auth.uid());

-- ---------------------------------------------------------------------------
-- Receipt storage: private bucket, files under <project_id>/<expense_id>/...
-- ---------------------------------------------------------------------------

insert into storage.buckets (id, name, public)
values ('receipts', 'receipts', false)
on conflict (id) do nothing;

drop policy if exists receipts_select on storage.objects;
create policy receipts_select on storage.objects for select to authenticated using (
  bucket_id = 'receipts' and public.is_member(((storage.foldername(name))[1])::uuid)
);
drop policy if exists receipts_insert on storage.objects;
create policy receipts_insert on storage.objects for insert to authenticated with check (
  bucket_id = 'receipts' and public.can_write(((storage.foldername(name))[1])::uuid)
);
drop policy if exists receipts_delete on storage.objects;
create policy receipts_delete on storage.objects for delete to authenticated using (
  bucket_id = 'receipts' and public.can_write(((storage.foldername(name))[1])::uuid)
);

-- ---------------------------------------------------------------------------
-- Grants. Newer Supabase projects no longer grant table access to the API roles
-- automatically, so give signed-in users table access explicitly.
-- Row-level security above still decides which rows each person can touch.
-- ---------------------------------------------------------------------------

grant usage on schema public to authenticated;
grant select, insert, update, delete on
  public.profiles, public.projects, public.project_members, public.categories,
  public.contractors, public.expenses, public.attachments
to authenticated;
grant select on public.categories to anon; -- lets the keep-alive job ping the database (returns no rows)

grant execute on function public.is_member(uuid) to authenticated;
grant execute on function public.can_write(uuid) to authenticated;
grant execute on function public.is_owner(uuid) to authenticated;
grant execute on function public.create_project(text, numeric) to authenticated;
grant execute on function public.claim_invites() to authenticated;

-- ===========================================================================
-- Update 2 (also in supabase/migrations/002_site_features.sql)
-- ===========================================================================
-- Update 2: shop credit, rate-based contracts, stage payments, quantity x rate,
-- split bills across houses, and extra Hyderabad categories.
--
-- Run once in Supabase: SQL Editor > New query > paste this whole file > Run.
-- Safe to run more than once, and it does not change or delete existing entries.

-- ---------------------------------------------------------------------------
-- Shops (material suppliers) and payments made to them for credit purchases
-- ---------------------------------------------------------------------------

create table if not exists public.shops (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  name text not null,
  phone text,
  category_id uuid references public.categories (id) on delete set null,
  opening_due numeric(14, 2) not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists shops_project_idx on public.shops (project_id);

create table if not exists public.shop_payments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  shop_id uuid not null references public.shops (id) on delete cascade,
  payment_date date not null default current_date,
  amount numeric(12, 2) not null check (amount > 0),
  payment_mode text check (payment_mode in ('cash', 'upi', 'bank', 'cheque')),
  paid_by_user_id uuid references auth.users (id),
  note text,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists shop_payments_shop_idx on public.shop_payments (shop_id);

-- ---------------------------------------------------------------------------
-- New expense fields (all optional)
-- ---------------------------------------------------------------------------

alter table public.expenses add column if not exists shop_id uuid references public.shops (id) on delete set null;
alter table public.expenses add column if not exists on_credit boolean not null default false;
alter table public.expenses add column if not exists quantity numeric(12, 3);
alter table public.expenses add column if not exists unit text;
alter table public.expenses add column if not exists rate numeric(12, 2);
alter table public.expenses add column if not exists split_group uuid;
alter table public.expenses add column if not exists split_total numeric(12, 2);
create index if not exists expenses_shop_idx on public.expenses (shop_id);

-- ---------------------------------------------------------------------------
-- Rate-based contracts (per sq ft, per day ...) and payment stages
-- ---------------------------------------------------------------------------

alter table public.contractors add column if not exists rate_type text not null default 'fixed';
alter table public.contractors add column if not exists rate numeric(12, 2);
alter table public.contractors add column if not exists quantity numeric(12, 2);
alter table public.contractors add column if not exists unit text;

do $$ begin
  alter table public.contractors add constraint contractors_rate_type_check check (rate_type in ('fixed', 'per_unit'));
exception when duplicate_object then null; end $$;

create table if not exists public.contractor_stages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  contractor_id uuid not null references public.contractors (id) on delete cascade,
  name text not null,
  amount numeric(14, 2) not null default 0,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists contractor_stages_contractor_idx on public.contractor_stages (contractor_id);

-- ---------------------------------------------------------------------------
-- Access rules
-- ---------------------------------------------------------------------------

alter table public.shops enable row level security;
alter table public.shop_payments enable row level security;
alter table public.contractor_stages enable row level security;

-- Anyone who can add entries can add a shop (they meet new shops on site); the owner edits or removes.
drop policy if exists shops_select on public.shops;
create policy shops_select on public.shops for select to authenticated using (public.is_member(project_id));
drop policy if exists shops_insert on public.shops;
create policy shops_insert on public.shops for insert to authenticated with check (public.can_write(project_id));
drop policy if exists shops_update on public.shops;
create policy shops_update on public.shops for update to authenticated
  using (public.can_write(project_id)) with check (public.can_write(project_id));
drop policy if exists shops_delete on public.shops;
create policy shops_delete on public.shops for delete to authenticated using (public.is_owner(project_id));

drop policy if exists shop_payments_select on public.shop_payments;
create policy shop_payments_select on public.shop_payments for select to authenticated using (public.is_member(project_id));
drop policy if exists shop_payments_insert on public.shop_payments;
create policy shop_payments_insert on public.shop_payments for insert to authenticated
  with check (public.can_write(project_id) and created_by = auth.uid());
drop policy if exists shop_payments_update on public.shop_payments;
create policy shop_payments_update on public.shop_payments for update to authenticated
  using (public.is_owner(project_id) or (public.can_write(project_id) and created_by = auth.uid()))
  with check (public.can_write(project_id));
drop policy if exists shop_payments_delete on public.shop_payments;
create policy shop_payments_delete on public.shop_payments for delete to authenticated
  using (public.is_owner(project_id) or (public.can_write(project_id) and created_by = auth.uid()));

drop policy if exists stages_select on public.contractor_stages;
create policy stages_select on public.contractor_stages for select to authenticated using (public.is_member(project_id));
drop policy if exists stages_write on public.contractor_stages;
create policy stages_write on public.contractor_stages for all to authenticated
  using (public.is_owner(project_id)) with check (public.is_owner(project_id));

grant select, insert, update, delete on public.shops, public.shop_payments, public.contractor_stages to authenticated;

-- ---------------------------------------------------------------------------
-- Extra categories common on Hyderabad sites, for new and existing houses
-- ---------------------------------------------------------------------------

create or replace function public.add_site_categories(p_project uuid)
returns void language sql security definer set search_path = public as $$
  insert into categories (project_id, name, sort_order)
  select p_project, c.name, 100 + c.ord
  from unnest(array[
    'Borewell and water tanker', 'Permissions and fees', 'Electricity and water connection',
    'Daily labour', 'Centring', 'Architect and engineer'
  ]) with ordinality as c(name, ord)
  where not exists (select 1 from categories x where x.project_id = p_project and lower(x.name) = lower(c.name));
$$;
revoke execute on function public.add_site_categories(uuid) from public, anon, authenticated;

do $$ declare r record; begin
  for r in select id from public.projects loop perform public.add_site_categories(r.id); end loop;
end $$;

-- New houses get them too.
create or replace function public.create_project(p_name text, p_budget numeric default null)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_email text;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  select email into v_email from auth.users where id = auth.uid();

  insert into profiles (id, email, display_name)
  values (auth.uid(), v_email, split_part(v_email, '@', 1))
  on conflict (id) do nothing;

  insert into projects (name, total_budget, created_by)
  values (coalesce(nullif(trim(p_name), ''), 'Our house'), p_budget, auth.uid())
  returning id into v_id;

  insert into project_members (project_id, user_id, role, invited_email, joined_at)
  values (v_id, auth.uid(), 'owner', lower(v_email), now());

  insert into categories (project_id, name, sort_order)
  select v_id, c.name, c.ord
  from unnest(array[
    'Mason', 'Plumber', 'Carpenter', 'Electrician', 'Painter', 'Steel', 'Cement',
    'Sand and bricks', 'Tiles', 'Transport', 'Miscellaneous'
  ]) with ordinality as c(name, ord);

  perform add_site_categories(v_id);
  return v_id;
end;
$$;
grant execute on function public.create_project(text, numeric) to authenticated;

-- Tell the API about the new tables and columns straight away.
notify pgrst, 'reload schema';

-- ===========================================================================
-- Update 3 (also in supabase/migrations/003_dashboard.sql)
-- ===========================================================================
-- Update 3: construction phases and material stock counts for the owner dashboard.
--
-- Run once in Supabase: SQL Editor > New query > paste this whole file > Run.
-- Safe to run more than once, and it does not change or delete existing entries.
-- If you have not run 002_site_features.sql yet, run that one first.

-- ---------------------------------------------------------------------------
-- House details used for estimates
-- ---------------------------------------------------------------------------

alter table public.projects add column if not exists start_date date;
alter table public.projects add column if not exists built_up_area numeric(10, 2);

-- ---------------------------------------------------------------------------
-- Phases. Only the planned length and the finish date are stored; start dates
-- are worked out from the phase before, so a delay moves everything after it.
-- ---------------------------------------------------------------------------

create table if not exists public.phases (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  kind text not null,                 -- foundation, structure, walls ... (links to typical material needs)
  name text not null,
  sort_order int not null default 0,
  planned_days int not null default 30 check (planned_days > 0),
  share_pct numeric(5, 2) not null default 0, -- typical share of the total budget
  budget numeric(14, 2),              -- owner's own figure; overrides the share
  done_on date,
  created_at timestamptz not null default now(),
  unique (project_id, kind)
);

-- Normally empty: an entry belongs to the phase that was running on its date.
-- Set only when someone picks a different phase (e.g. tiles bought early).
alter table public.expenses add column if not exists phase_id uuid references public.phases (id) on delete set null;

-- ---------------------------------------------------------------------------
-- "How much is left on site" counts
-- ---------------------------------------------------------------------------

create table if not exists public.stock_counts (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete cascade,
  unit text not null,
  quantity_left numeric(12, 3) not null check (quantity_left >= 0),
  count_date date not null default current_date,
  created_by uuid references auth.users (id) default auth.uid(),
  created_at timestamptz not null default now()
);
create index if not exists stock_counts_project_idx on public.stock_counts (project_id, category_id);

-- ---------------------------------------------------------------------------
-- Access rules: everyone in the house reads; the owner plans phases; anyone who
-- can add entries can record a stock count.
-- ---------------------------------------------------------------------------

alter table public.phases enable row level security;
alter table public.stock_counts enable row level security;

drop policy if exists phases_select on public.phases;
create policy phases_select on public.phases for select to authenticated using (public.is_member(project_id));
drop policy if exists phases_write on public.phases;
create policy phases_write on public.phases for all to authenticated
  using (public.is_owner(project_id)) with check (public.is_owner(project_id));

drop policy if exists stock_counts_select on public.stock_counts;
create policy stock_counts_select on public.stock_counts for select to authenticated using (public.is_member(project_id));
drop policy if exists stock_counts_insert on public.stock_counts;
create policy stock_counts_insert on public.stock_counts for insert to authenticated
  with check (public.can_write(project_id) and created_by = auth.uid());
drop policy if exists stock_counts_delete on public.stock_counts;
create policy stock_counts_delete on public.stock_counts for delete to authenticated
  using (public.is_owner(project_id) or (public.can_write(project_id) and created_by = auth.uid()));

grant select, insert, update, delete on public.phases to authenticated;
grant select, insert, delete on public.stock_counts to authenticated;

-- Tell the API about the new tables and columns straight away.
notify pgrst, 'reload schema';
