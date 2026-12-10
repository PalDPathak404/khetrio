import type { PreferredLanguage } from '@khetrio/shared';

export const LANGUAGE_COOKIE_NAME = 'khetrio_lang';

export function normalizeLanguage(value: string | undefined | null): PreferredLanguage {
  if (value === 'gu' || value === 'hi' || value === 'en') {
    return value;
  }
  return 'gu';
}

