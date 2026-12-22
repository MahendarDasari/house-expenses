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
