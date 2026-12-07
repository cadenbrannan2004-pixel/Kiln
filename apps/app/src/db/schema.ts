import { real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

export const bodyweight = sqliteTable('bodyweight', {
  id: text('id').primaryKey(),
  user_id: text('user_id').notNull(),
  kg: real('kg').notNull(),
  updated_at: text('updated_at').notNull(),
  deleted_at: text('deleted_at'),
});
