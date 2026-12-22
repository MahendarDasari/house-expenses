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
