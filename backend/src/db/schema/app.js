// Docuflow's own tables ("df_" prefix), created by db/sql/*.sql. The old system's tables are never changed.
import { bit, datetime2, int, mssqlTable, tinyint, varchar } from 'drizzle-orm/mssql-core';

export const dfUserSettings = mssqlTable('df_user_settings', {
  userId: int('user_id').primaryKey(),
  themeMode: varchar('theme_mode', { length: 10 }).notNull().default('light'),
  colorTheme: varchar('color_theme', { length: 30 }).notNull().default('ocean'),
  fontFamily: varchar('font_family', { length: 40 }).notNull().default('inter'),
  fontSize: tinyint('font_size').notNull().default(13),
  sidebarCollapsed: bit('sidebar_collapsed').notNull().default(false),
  updatedAt: datetime2('updated_at', { mode: 'date', precision: 0 }).notNull(),
});
