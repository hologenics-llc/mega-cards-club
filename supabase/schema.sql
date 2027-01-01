-- ============ Creatures of Aeldermark, phase 1 ============
create extension if not exists pgcrypto;

-- Player profile (display identity; save lives in `saves`)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  character_id text,               -- ace/nova/rowan/skye/jun
  is_anonymous boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One save blob per player. `state` = the game's existing save object verbatim:
-- collection, decks+presets, coins, pack inventory, story flags, position/facing,
-- reward cooldowns, unlocks, settings. Extracted columns for cheap queries/sorting.
create table public.saves (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null,
  save_version int not null default 1,
  coins int not null default 0,
  medals int not null default 0,
  updated_at timestamptz not null default now()
);

-- Art Studio mappings: which card printing a player's upload overrides + framing.
-- The image itself is in the private `user-art` bucket at <user_id>/<card_id>.webp
create table public.custom_art (
  user_id uuid not null references auth.users(id) on delete cascade,
  card_id text not null,           -- stable game card ID (legacy IDs included)
  scope text not null default 'printing' check (scope in ('printing','all')),
  fit text not null default 'cover' check (fit in ('cover','contain')),
  zoom numeric not null default 1,
  pan_x numeric not null default 0,
  pan_y numeric not null default 0,
  storage_path text not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, card_id)
);

-- Built-in art manifest: lets art updates ship without a game rebuild.
-- Public read; writes only via service_role (upload script).
create table public.card_art (
  card_id text primary key,
  version text not null default 'v1',
  full_path text not null,         -- card-art/v1/full/<card_id>.webp
  thumb_path text not null,
  updated_at timestamptz not null default now()
);

-- ============ Row Level Security ============
alter table public.profiles   enable row level security;
alter table public.saves      enable row level security;
alter table public.custom_art enable row level security;
alter table public.card_art   enable row level security;

-- profiles: read own; update own. (Insert via trigger below; no client insert.)
create policy "profiles read own"   on public.profiles
  for select using (auth.uid() = id);
create policy "profiles update own" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- saves: full own-row access (anonymous users are `authenticated` role too)
create policy "saves own row" on public.saves
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- custom_art: full own-row access
create policy "custom_art own rows" on public.custom_art
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- card_art manifest: anyone (even signed-out) may read; nobody client-side writes
create policy "card_art public read" on public.card_art
  for select using (true);

-- Auto-create profile on signup (incl. anonymous)
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, is_anonymous)
  values (new.id, coalesce(new.is_anonymous, false))
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep updated_at honest
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
create trigger saves_touch      before update on public.saves
  for each row execute function public.touch_updated_at();
create trigger profiles_touch   before update on public.profiles
  for each row execute function public.touch_updated_at();
create trigger custom_art_touch before update on public.custom_art
  for each row execute function public.touch_updated_at();

-- ============ Storage buckets + policies ============
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('card-art', 'card-art', true,  2097152, array['image/webp','image/png']),
  ('user-art', 'user-art', false, 2097152, array['image/webp','image/png','image/jpeg'])
on conflict (id) do nothing;

-- card-art: public read (CDN), no client writes (service_role bypasses RLS)
create policy "card-art public read" on storage.objects
  for select using (bucket_id = 'card-art');

-- user-art: each player only inside their own <user_id>/ folder
create policy "user-art read own" on storage.objects
  for select using (bucket_id = 'user-art'
    and (storage.foldername(name))[1] = auth.uid()::text);
create policy "user-art insert own" on storage.objects
  for insert with check (bucket_id = 'user-art'
    and (storage.foldername(name))[1] = auth.uid()::text);
create policy "user-art update own" on storage.objects
  for update using (bucket_id = 'user-art'
    and (storage.foldername(name))[1] = auth.uid()::text);
create policy "user-art delete own" on storage.objects
  for delete using (bucket_id = 'user-art'
    and (storage.foldername(name))[1] = auth.uid()::text);
-- PHASE 2: async/live duels. Server-authoritative state is the hard part:
-- hidden info (hands, Prizes, deck order) must never reach the opponent's client,
-- so match state needs per-player views / an Edge Function referee, not raw rows.
-- Sketch:
--   matches(id, player_a, player_b, status, winner, created_at, updated_at)
--   match_state(match_id, public_state jsonb, private_a jsonb, private_b jsonb,
--               turn, version)  -- version for optimistic concurrency
--   match_moves(id, match_id, player, move jsonb, created_at)  -- append-only log
-- Realtime: subscribe to match_state changes (Free: 200 peak connections,
-- 2M messages/mo — plenty for friends-scale). RLS: only the two players;
-- private_* columns readable only by their owner (column-level via views/RPC).
