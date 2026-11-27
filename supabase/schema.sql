-- Run this entire file in Supabase Dashboard > SQL Editor.
-- Supabase Auth stores password hashes; this app never stores or reads passwords.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (char_length(username) between 3 and 20),
  created_at timestamptz not null default now()
);
create table if not exists public.game_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  cookies bigint not null default 0 check (cookies >= 0),
  total_cookies bigint not null default 0 check (total_cookies >= 0),
  high_score bigint not null default 0 check (high_score >= 0),
  clicks bigint not null default 0 check (clicks >= 0),
  owned_upgrades jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
create table if not exists public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('developer','admin')),
  primary key(user_id,role)
);

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare requested_name text;
begin
  requested_name := coalesce(new.raw_user_meta_data->>'username', split_part(new.email,'@',1));
  requested_name := left(regexp_replace(requested_name, '[^a-zA-Z0-9_-]', '', 'g'),20);
  if char_length(requested_name)<3 then requested_name := 'Baker' || left(replace(new.id::text,'-',''),8); end if;
  if exists(select 1 from public.profiles where lower(username)=lower(requested_name)) then
    requested_name := left(requested_name,14) || left(replace(new.id::text,'-',''),6);
  end if;
  insert into public.profiles(id,username) values(new.id,requested_name);
  insert into public.game_state(user_id) values(new.id);
  return new;
end; $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute procedure public.handle_new_user();

-- Username-to-email resolution is handled by the private username-login Edge Function.

create or replace view public.leaderboard as
select p.username, g.high_score
from public.profiles p join public.game_state g on g.user_id=p.id;

alter table public.profiles enable row level security;
alter table public.game_state enable row level security;
alter table public.user_roles enable row level security;
grant select, update on public.profiles to authenticated;
grant select, insert, update on public.game_state to authenticated;
grant select on public.user_roles to authenticated;
grant select on public.leaderboard to authenticated;

drop policy if exists "profiles are public to signed in players" on public.profiles;
create policy "profiles are public to signed in players" on public.profiles for select to authenticated using (true);
drop policy if exists "players edit own profile" on public.profiles;
create policy "players edit own profile" on public.profiles for update to authenticated using (auth.uid()=id) with check (auth.uid()=id);
drop policy if exists "players read own game" on public.game_state;
create policy "players read own game" on public.game_state for select to authenticated using (auth.uid()=user_id);
drop policy if exists "players create own game" on public.game_state;
create policy "players create own game" on public.game_state for insert to authenticated with check (auth.uid()=user_id);
drop policy if exists "players update own game" on public.game_state;
create policy "players update own game" on public.game_state for update to authenticated using (auth.uid()=user_id) with check (auth.uid()=user_id);
drop policy if exists "players read own roles" on public.user_roles;
create policy "players read own roles" on public.user_roles for select to authenticated using (auth.uid()=user_id);
-- Important: never add client-side insert/update policies for user_roles.
