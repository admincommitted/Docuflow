import { z } from 'zod';
import { COLOR_THEME_IDS, FONT_FAMILY_IDS, FONT_SIZE } from './settings.constants.js';

export const appearanceBody = z.object({
  themeMode: z.enum(['light', 'dark']),
  colorTheme: z.enum(COLOR_THEME_IDS),
  fontFamily: z.enum(FONT_FAMILY_IDS),
  fontSize: z.coerce.number().int().min(FONT_SIZE.min).max(FONT_SIZE.max),
  sidebarCollapsed: z.boolean(),
});
