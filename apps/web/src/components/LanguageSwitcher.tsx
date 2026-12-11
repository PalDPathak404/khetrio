'use client';

import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Globe } from 'lucide-react';
import { LANGUAGE_LABELS, type PreferredLanguage } from '@khetrio/shared';
import { colors } from '@khetrio/ui-tokens';
import { useRouter } from 'next/navigation';
import { LANGUAGE_COOKIE_NAME } from '@/lib/language';

const LANGUAGES: readonly PreferredLanguage[] = ['en', 'hi', 'mr', 'gu'];
const SHORT_LABELS: Record<PreferredLanguage, string> = {
  en: 'EN',
  hi: 'हि',
  mr: 'मर',
  gu: 'ગુ',
};

export const LANGUAGE_CHANGE_EVENT = 'khetrio:lang-change';

interface LanguageSwitcherProps {
  currentLang: PreferredLanguage;
  onChange?: (lang: PreferredLanguage) => void;
  compact?: boolean;
}

export function LanguageSwitcher({ currentLang, onChange, compact = false }: LanguageSwitcherProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, [open]);

  const handleSelect = (lang: PreferredLanguage) => {
    document.cookie = `${LANGUAGE_COOKIE_NAME}=${lang}; path=/; max-age=31536000; SameSite=Lax`;
    window.dispatchEvent(new CustomEvent<PreferredLanguage>(LANGUAGE_CHANGE_EVENT, { detail: lang }));
    if (onChange) {
      onChange(lang);
    }
    setOpen(false);
    router.refresh();
  };

  if (compact) {
    return (
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-label="Select language"
          className="inline-flex items-center gap-1.5 h-10 px-2.5 rounded-lg border text-sm font-semibold whitespace-nowrap shrink-0 transition-colors"
          style={{
            backgroundColor: open ? colors.forest700 : 'rgba(255,255,255,0.06)',
            borderColor: 'rgba(220,229,221,0.28)',
            color: colors.ivory50,
          }}
        >
          <Globe className="w-4 h-4 shrink-0" style={{ color: colors.gold500 }} aria-hidden="true" />
          <span>{SHORT_LABELS[currentLang]}</span>
          <ChevronDown className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
        </button>

        {open && (
          <div
            role="listbox"
            aria-label="Language options"
            className="absolute right-0 mt-2 w-40 rounded-xl border shadow-xl p-1.5 z-50 space-y-0.5"
            style={{ backgroundColor: colors.ivory50, borderColor: colors.sage200, color: colors.ink900 }}
          >
            {LANGUAGES.map((lang) => {
              const active = lang === currentLang;
              return (
                <button
                  key={lang}
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => handleSelect(lang)}
                  className="w-full min-h-[40px] px-3 rounded-lg flex items-center justify-between text-sm font-semibold transition-colors"
                  style={{
                    backgroundColor: active ? colors.gold100 : 'transparent',
                    color: active ? colors.forest900 : colors.ink900,
                  }}
                >
                  <span>{LANGUAGE_LABELS[lang]}</span>
                  {active && <Check className="w-4 h-4" style={{ color: colors.forest700 }} aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  }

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
            className="min-h-[44px] px-3 py-2 text-base whitespace-nowrap shrink-0 rounded-lg border font-semibold transition-colors"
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
