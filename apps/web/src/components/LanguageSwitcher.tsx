'use client';

import { LANGUAGE_LABELS, type PreferredLanguage } from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { useRouter } from 'next/navigation';
import { LANGUAGE_COOKIE_NAME } from '@/lib/language';

const LANGUAGES: readonly PreferredLanguage[] = ['gu', 'hi', 'en'];
export const LANGUAGE_CHANGE_EVENT = 'khetrio:lang-change';

interface LanguageSwitcherProps {
  currentLang: PreferredLanguage;
  onChange?: (lang: PreferredLanguage) => void;
  compact?: boolean;
}

export function LanguageSwitcher({ currentLang, onChange, compact = false }: LanguageSwitcherProps) {
  const router = useRouter();

  const handleSelect = (lang: PreferredLanguage) => {
    document.cookie = `${LANGUAGE_COOKIE_NAME}=${lang}; path=/; max-age=31536000; SameSite=Lax`;
    window.dispatchEvent(new CustomEvent<PreferredLanguage>(LANGUAGE_CHANGE_EVENT, { detail: lang }));
    if (onChange) {
      onChange(lang);
    }
    router.refresh();
  };

  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label="Language selector">
      {LANGUAGES.map((lang) => {
        const active = lang === currentLang;
        return (
          <button
            key={lang}
            type="button"
            onClick={() => handleSelect(lang)}
            aria-pressed={active}
            className={`${compact ? 'min-h-[44px] px-2.5 py-1.5 text-sm' : 'min-h-[44px] px-3 py-2 text-base'} whitespace-nowrap shrink-0 rounded-lg border font-semibold transition-colors`}
            style={{
              backgroundColor: active ? colors.gold500 : colors.forest700,
              borderColor: active ? colors.gold500 : colors.sage600,
              color: active ? colors.ink900 : colors.ivory50,
            }}
          >
            {LANGUAGE_LABELS[lang]}
          </button>
        );
      })}
    </div>
  );
}
