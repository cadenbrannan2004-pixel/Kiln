DROP TABLE IF EXISTS `bodyweight`; -- spike-era table without `date`; spike data is disposable
--> statement-breakpoint
CREATE TABLE `bodyweight` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`date` text NOT NULL,
	`kg` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `exercise` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`name` text NOT NULL,
	`primary_muscle` text NOT NULL,
	`equipment` text
);
--> statement-breakpoint
CREATE TABLE `food` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`source` text NOT NULL,
	`source_id` text,
	`name` text NOT NULL,
	`brand` text,
	`serving_g` real,
	`kcal_100g` real NOT NULL,
	`protein_100g` real NOT NULL,
	`carbs_100g` real NOT NULL,
	`fat_100g` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `food_log` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`date` text NOT NULL,
	`slot` text NOT NULL,
	`food_id` text NOT NULL,
	`grams` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `meal_template` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `meal_template_item` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`template_id` text NOT NULL,
	`food_id` text NOT NULL,
	`grams` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `profile` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`sex` text,
	`birth_year` integer,
	`height_cm` real,
	`activity_factor` real,
	`unit_pref` text DEFAULT 'kg' NOT NULL
);
--> statement-breakpoint
CREATE TABLE `targets` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`effective_from` text NOT NULL,
	`kcal` real NOT NULL,
	`protein_g` real NOT NULL,
	`carbs_g` real NOT NULL,
	`fat_g` real NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workout_session` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`started_at` text NOT NULL,
	`ended_at` text,
	`template_id` text,
	`notes` text
);
--> statement-breakpoint
CREATE TABLE `workout_set` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`session_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`reps` integer NOT NULL,
	`kg` real NOT NULL,
	`rpe` real,
	`is_warmup` integer DEFAULT false NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workout_template` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `workout_template_item` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`updated_at` text NOT NULL,
	`deleted_at` text,
	`template_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`target_sets` integer,
	`target_reps` integer
);
