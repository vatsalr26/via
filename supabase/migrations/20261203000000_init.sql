-- VIA: optional accounts. Supabase holds only what a signed-in person chose to sync
-- (saved trips, multi-city trips, places, favourite stops) and shared trip links.
-- Everything works signed out; nothing here is needed for planning.

create table if not exists public.user_items (
  user_id    uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  kind       text        not null check (kind in ('trip', 'multi', 'place', 'stop')),
  item_id    text        not null check (char_length(item_id) between 1 and 200),
  data       jsonb       not null check (octet_length(data::text) <= 200000),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, item_id)
);

alter table public.user_items enable row level security;

-- A person can read and change only their own rows. Anonymous users get nothing.
create policy "user_items: owner reads"   on public.user_items for select to authenticated using ((select auth.uid()) = user_id);
create policy "user_items: owner inserts" on public.user_items for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "user_items: owner updates" on public.user_items for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "user_items: owner deletes" on public.user_items for delete to authenticated using ((select auth.uid()) = user_id);

create index if not exists user_items_user_kind on public.user_items (user_id, kind);

-- Shared trips: a signed-in person can publish a trip under an unguessable id; anyone with
-- the link can read it until it expires. VIA's normal share links carry the trip in the URL
-- and need no account; this table is for links that should stay short or be revoked.
create table if not exists public.shared_trips (
  id         text        primary key check (id ~ '^[A-Za-z0-9_-]{16,40}$'),
  created_by uuid        not null default auth.uid() references auth.users (id) on delete cascade,
  data       jsonb       not null check (octet_length(data::text) <= 50000),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '90 days'
);

alter table public.shared_trips enable row level security;

create policy "shared_trips: anyone reads unexpired" on public.shared_trips for select to anon, authenticated using (expires_at > now());
create policy "shared_trips: owner creates"          on public.shared_trips for insert to authenticated with check ((select auth.uid()) = created_by);
create policy "shared_trips: owner deletes"          on public.shared_trips for delete to authenticated using ((select auth.uid()) = created_by);

-- Keep updated_at honest.
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger user_items_touch before update on public.user_items
  for each row execute function public.touch_updated_at();
