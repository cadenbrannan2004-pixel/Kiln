-- Goal and pace (docs/tasks/040-goals-weight-checkin.md). goal_rate_pct is the planned weekly bodyweight change
-- as % of bodyweight; a finite upper bound also rejects NaN and Infinity. Maintaining has no rate.
alter table profile
  add column goal text not null default 'maintain' check (goal in ('cut', 'maintain', 'bulk')),
  add column goal_rate_pct numeric check (goal_rate_pct > 0 and goal_rate_pct <= 1.5),
  add constraint profile_goal_rate_check check (goal <> 'maintain' or goal_rate_pct is null);
