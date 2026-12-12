-- Timed meals (docs/tasks/030-timed-meals.md): the four fixed slots become any number of meals per day,
-- each started at a local wall-clock minute. date + minute_of_day (not a timestamptz) keep a meal under the
-- day it was logged on even if the device's time zone changes.

create table meal (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  date date not null,
  minute_of_day int not null check (minute_of_day between 0 and 1439),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (id, user_id, date) -- target for food_log's FK: a log shares its meal's owner and date
);

alter table meal enable row level security;
revoke all on meal from public, anon, authenticated;
grant select, insert, update on meal to authenticated;
create index on meal (user_id, updated_at);
create policy own_rows on meal for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Backfill: one meal per existing (user, date, slot) group, at a default local time
-- (breakfast 08:00, lunch 12:30, snack 15:30, dinner 18:30). A group whose logs are all deleted gets a deleted meal.
alter table food_log add column meal_id uuid;

insert into meal (user_id, date, minute_of_day, updated_at, deleted_at)
select user_id, date, slot_minute, max(updated_at), case when bool_and(deleted_at is not null) then max(deleted_at) end
from (select *, case slot when 'breakfast' then 480 when 'lunch' then 750 when 'snack' then 930 when 'dinner' then 1110 end as slot_minute
      from food_log) l
group by user_id, date, slot_minute;

update food_log l set meal_id = m.id
from meal m
where m.user_id = l.user_id and m.date = l.date
  and m.minute_of_day = case l.slot when 'breakfast' then 480 when 'lunch' then 750 when 'snack' then 930 when 'dinner' then 1110 end;

alter table food_log
  alter column meal_id set not null,
  add foreign key (meal_id, user_id, date) references meal (id, user_id, date),
  drop column slot;

create index on food_log (meal_id);
