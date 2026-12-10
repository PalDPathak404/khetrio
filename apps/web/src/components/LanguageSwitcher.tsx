'use client';

import { LANGUAGE_LABELS, type PreferredLanguage } from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { useRouter } from 'next/navigation';
import { LANGUAGE_COOKIE_NAME } from '@/lib/language';

const LANGUAGES: readonly PreferredLanguage[] = ['gu', 'hi', 'en'];

interface LanguageSwitcherProps {
  currentLang: PreferredLanguage;
  onChange?: (lang: PreferredLanguage) => void;
}

export function LanguageSwitcher({ currentLang, onChange }: LanguageSwitcherProps) {
  const router = useRouter();

  const handleSelect = (lang: PreferredLanguage) => {
    document.cookie = `${LANGUAGE_COOKIE_NAME}=${lang}; path=/; max-age=31536000; SameSite=Lax`;
    if (onChange) {
      onChange(lang);
    }
    router.refresh();
  };

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label="Language selector">
      {LANGUAGES.map((lang) => {
        const active = lang === currentLang;
        return (
          <button
            key={lang}
            type="button"
            onClick={() => handleSelect(lang)}
            aria-pressed={active}
            className="min-h-[44px] rounded-lg border px-3 py-2 text-base font-medium transition-colors"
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

