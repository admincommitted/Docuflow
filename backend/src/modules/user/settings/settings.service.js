import { eq } from 'drizzle-orm';
import { db } from '../../../config/database.js';
import { dfUserSettings } from '../../../db/schema/index.js';
import { DEFAULT_APPEARANCE } from './settings.constants.js';

const appearanceColumns = {
  themeMode: dfUserSettings.themeMode,
  colorTheme: dfUserSettings.colorTheme,
  fontFamily: dfUserSettings.fontFamily,
  fontSize: dfUserSettings.fontSize,
  sidebarCollapsed: dfUserSettings.sidebarCollapsed,
};

/** The user's saved look, or the defaults when they never changed it. */
export async function getAppearance(userId) {
  const [saved] = await db.select(appearanceColumns).from(dfUserSettings).where(eq(dfUserSettings.userId, userId));
  return saved ? { ...saved, sidebarCollapsed: Boolean(saved.sidebarCollapsed) } : { ...DEFAULT_APPEARANCE };
}

export async function saveAppearance(userId, appearance) {
  const values = { ...appearance, updatedAt: new Date() };
  const updated = await db
    .update(dfUserSettings)
    .set(values)
    .output({ inserted: { userId: dfUserSettings.userId } })
    .where(eq(dfUserSettings.userId, userId));
  if (!updated.length) await db.insert(dfUserSettings).values({ userId, ...values });
  return getAppearance(userId);
}
