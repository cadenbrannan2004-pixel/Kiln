-- Pull cursor for sync (docs/tasks/044-cloud-sync.md). `updated_at` is written by the device that made the edit, so an
-- edit made offline and pushed later carries an old `updated_at` that another device's pull cursor has already passed.
-- `synced_at` is stamped by the server on every insert and update; devices pull `synced_at > cursor`, and LWW still
-- compares `updated_at`. Clients never send it (the trigger overwrites any value).

create function public.stamp_synced_at() returns trigger
  language plpgsql set search_path = '' as $$
begin
  new.synced_at := clock_timestamp();
  return new;
end $$;

revoke all on function public.stamp_synced_at() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array[
    'profile', 'targets', 'food', 'meal_template', 'meal_template_item', 'meal', 'food_log',
    'bodyweight', 'exercise', 'workout_template', 'workout_template_item',
    'workout_session', 'workout_set'
  ] loop
    execute format('alter table %I add column synced_at timestamptz not null default clock_timestamp()', t);
    execute format('create trigger stamp_synced_at before insert or update on %I
                      for each row execute function public.stamp_synced_at()', t);
    execute format('create index on %I (synced_at)', t);
  end loop;
end $$;
