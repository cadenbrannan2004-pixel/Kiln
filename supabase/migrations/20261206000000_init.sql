-- Liftlog v1 schema (docs/PDR.md#33-data-model-v1).
-- Every table: id uuid, user_id, updated_at, deleted_at. Soft delete only (no DELETE grant).
-- Weights in kg, energy in kcal.

create table profile (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique default auth.uid() references auth.users on delete cascade,
  sex text check (sex in ('male', 'female')),
  birth_year int check (birth_year between 1900 and 2100),
  height_cm numeric check (height_cm > 0),
  activity_factor numeric check (activity_factor between 1 and 2.5),
  unit_pref text not null default 'kg' check (unit_pref in ('kg', 'lb')),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table targets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  effective_from date not null,
  kcal numeric not null check (kcal >= 0),
  protein_g numeric not null check (protein_g >= 0),
  carbs_g numeric not null check (carbs_g >= 0),
  fat_g numeric not null check (fat_g >= 0),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- user_id null = shared/seeded row, readable by everyone, writable by no one.
create table food (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users on delete cascade,
  source text not null check (source in ('off', 'usda', 'custom')),
  source_id text,
  name text not null,
  brand text,
  serving_g numeric check (serving_g > 0),
  kcal_100g numeric not null check (kcal_100g >= 0),
  protein_100g numeric not null check (protein_100g >= 0),
  carbs_100g numeric not null check (carbs_100g >= 0),
  fat_100g numeric not null check (fat_100g >= 0),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table meal_template (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id) -- target for composite FKs: children must share the owner
);

create table meal_template_item (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  template_id uuid not null,
  food_id uuid not null references food,
  grams numeric not null check (grams > 0),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (template_id, user_id) references meal_template (id, user_id)
);

create table food_log (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  slot text not null check (slot in ('breakfast', 'lunch', 'dinner', 'snack')),
  food_id uuid not null references food,
  grams numeric not null check (grams > 0),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table bodyweight (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  kg numeric not null check (kg > 0),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table exercise (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users on delete cascade,
  name text not null,
  primary_muscle text not null,
  equipment text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table workout_template (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id) -- target for composite FKs: children must share the owner
);

create table workout_template_item (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  template_id uuid not null,
  exercise_id uuid not null references exercise,
  position int not null,
  target_sets int check (target_sets > 0),
  target_reps int check (target_reps > 0),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (template_id, user_id) references workout_template (id, user_id)
);

create table workout_session (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz check (ended_at >= started_at),
  template_id uuid,
  notes text,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (template_id, user_id) references workout_template (id, user_id),
  unique (id, user_id) -- target for composite FKs: children must share the owner
);

create table workout_set (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  session_id uuid not null,
  exercise_id uuid not null references exercise,
  position int not null,
  reps int not null check (reps >= 0),
  kg numeric not null check (kg >= 0),
  rpe numeric check (rpe between 1 and 10),
  is_warmup boolean not null default false,
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  foreign key (session_id, user_id) references workout_session (id, user_id)
);

-- RLS, grants and sync index on every table. No DELETE grant: soft delete only.
do $$
declare t text;
begin
  foreach t in array array[
    'profile', 'targets', 'food', 'meal_template', 'meal_template_item', 'food_log',
    'bodyweight', 'exercise', 'workout_template', 'workout_template_item',
    'workout_session', 'workout_set'
  ] loop
    execute format('alter table %I enable row level security', t);
    execute format('revoke all on %I from anon, authenticated', t);
    execute format('grant select, insert, update on %I to authenticated', t);
    execute format('create index on %I (user_id, updated_at)', t);
    execute format(
      'create policy own_rows on %I for all to authenticated
         using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);
  end loop;
end $$;

-- Shared/seeded rows (user_id null) are readable but not writable.
create policy shared_rows_read on food for select to authenticated using (user_id is null);
create policy shared_rows_read on exercise for select to authenticated using (user_id is null);

-- Foreign keys skip RLS, so a user could otherwise point at another user's private food/exercise.
-- These restrictive policies (ANDed with own_rows) only allow own or shared rows.
create policy own_or_shared_food on meal_template_item as restrictive for insert to authenticated
  with check (exists (select 1 from food f where f.id = food_id and (f.user_id is null or f.user_id = (select auth.uid()))));
create policy own_or_shared_food_upd on meal_template_item as restrictive for update to authenticated
  with check (exists (select 1 from food f where f.id = food_id and (f.user_id is null or f.user_id = (select auth.uid()))));
create policy own_or_shared_food on food_log as restrictive for insert to authenticated
  with check (exists (select 1 from food f where f.id = food_id and (f.user_id is null or f.user_id = (select auth.uid()))));
create policy own_or_shared_food_upd on food_log as restrictive for update to authenticated
  with check (exists (select 1 from food f where f.id = food_id and (f.user_id is null or f.user_id = (select auth.uid()))));
create policy own_or_shared_exercise on workout_template_item as restrictive for insert to authenticated
  with check (exists (select 1 from exercise e where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))));
create policy own_or_shared_exercise_upd on workout_template_item as restrictive for update to authenticated
  with check (exists (select 1 from exercise e where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))));
create policy own_or_shared_exercise on workout_set as restrictive for insert to authenticated
  with check (exists (select 1 from exercise e where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))));
create policy own_or_shared_exercise_upd on workout_set as restrictive for update to authenticated
  with check (exists (select 1 from exercise e where e.id = exercise_id and (e.user_id is null or e.user_id = (select auth.uid()))));
