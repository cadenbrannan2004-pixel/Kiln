CREATE TABLE `meal` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`date` text NOT NULL,
	`minute_of_day` integer NOT NULL
);
--> statement-breakpoint
-- Hand-edited (card 030): drizzle-kit's `ADD meal_id NOT NULL` fails on a non-empty table and would lose the slot.
-- One meal per (user, date, slot) group, at the same default times as the server migration
-- (breakfast 08:00, lunch 12:30, snack 15:30, dinner 18:30). All logs deleted → the meal is deleted. Ids are UUID v4.
INSERT INTO `meal` (`id`, `user_id`, `updated_at`, `deleted_at`, `date`, `minute_of_day`)
SELECT
	lower(hex(randomblob(4)) || '-' || hex(randomblob(2)) || '-4' || substr(hex(randomblob(2)), 2) || '-'
		|| substr('89ab', 1 + abs(random() % 4), 1) || substr(hex(randomblob(2)), 2) || '-' || hex(randomblob(6))),
	`user_id`, max(`updated_at`), CASE WHEN count(`deleted_at`) = count(*) THEN max(`deleted_at`) END, `date`, `minute`
FROM (
	SELECT *, CASE `slot` WHEN 'breakfast' THEN 480 WHEN 'lunch' THEN 750 WHEN 'snack' THEN 930 WHEN 'dinner' THEN 1110 END AS `minute`
	FROM `food_log`
)
GROUP BY `user_id`, `date`, `minute`;
--> statement-breakpoint
CREATE TABLE `__new_food_log` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`date` text NOT NULL,
	`meal_id` text NOT NULL,
	`food_id` text NOT NULL,
	`grams` real NOT NULL
);
--> statement-breakpoint
INSERT INTO `__new_food_log` (`id`, `user_id`, `updated_at`, `deleted_at`, `date`, `meal_id`, `food_id`, `grams`)
SELECT l.`id`, l.`user_id`, l.`updated_at`, l.`deleted_at`, l.`date`, m.`id`, l.`food_id`, l.`grams`
FROM `food_log` l
JOIN `meal` m ON m.`user_id` = l.`user_id` AND m.`date` = l.`date`
	AND m.`minute_of_day` = CASE l.`slot` WHEN 'breakfast' THEN 480 WHEN 'lunch' THEN 750 WHEN 'snack' THEN 930 WHEN 'dinner' THEN 1110 END;
--> statement-breakpoint
DROP TABLE `food_log`;
--> statement-breakpoint
ALTER TABLE `__new_food_log` RENAME TO `food_log`;
