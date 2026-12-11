import type { PreferredLanguage } from './types';

export * from './types';
export * from './schemas';
export * from './pricing';
export * from './state-machine';
export * from './i18n';
export * from './marketplace';
export * from './booking';
export * from './voice';
export * from './owner-dashboard';
export * from './fair-rate';
export * from './reliability';
export * from './phone';
export * from './recommendations';
export * from './media';

export const KHETRIO_APP_META = {
  name: 'Khetrio',
  tagline: 'Machinery when your farm needs it.',
  supportedLanguages: ['en', 'hi', 'mr', 'gu'] as const satisfies readonly PreferredLanguage[],
  version: '0.1.0',
} as const;

export interface SharedHealthStatus {
  status: 'ok';
  service: 'khetrio-shared';
  version: string;
}

export function getSharedHealth(): SharedHealthStatus {
  return {
    status: 'ok',
    service: 'khetrio-shared',
    version: KHETRIO_APP_META.version,
  };
}
