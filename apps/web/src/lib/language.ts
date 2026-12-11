import type { PreferredLanguage } from '@khetrio/shared';

export const LANGUAGE_COOKIE_NAME = 'khetrio_lang';

export function normalizeLanguage(value: string | undefined | null): PreferredLanguage {
  if (value === 'en' || value === 'hi' || value === 'mr' || value === 'gu') {
    return value;
  }
  return 'en';
}

