export interface CountryDialCodeOption {
  code: string;
  country: string;
  flag: string;
  label: string;
}

export const DEFAULT_DIAL_CODE = '+91';

export const COUNTRY_DIAL_CODES: readonly CountryDialCodeOption[] = [
  { code: '+91', country: 'India', flag: '🇮🇳', label: 'India (+91)' },
  { code: '+1', country: 'United States / Canada', flag: '🇺🇸', label: 'US / Canada (+1)' },
  { code: '+44', country: 'United Kingdom', flag: '🇬🇧', label: 'United Kingdom (+44)' },
  { code: '+971', country: 'United Arab Emirates', flag: '🇦🇪', label: 'UAE (+971)' },
  { code: '+61', country: 'Australia', flag: '🇦🇺', label: 'Australia (+61)' },
  { code: '+65', country: 'Singapore', flag: '🇸🇬', label: 'Singapore (+65)' },
  { code: '+49', country: 'Germany', flag: '🇩🇪', label: 'Germany (+49)' },
  { code: '+254', country: 'Kenya', flag: '🇰🇪', label: 'Kenya (+254)' },
  { code: '+977', country: 'Nepal', flag: '🇳🇵', label: 'Nepal (+977)' },
  { code: '+880', country: 'Bangladesh', flag: '🇧🇩', label: 'Bangladesh (+880)' },
] as const;

/**
 * Splits a stored E.164 number (e.g. "+919876543210") into dial code and local digits.
 * Defaults to India (+91) when empty or unprefixed.
 */
export function splitE164Phone(value: string | null | undefined): {
  dialCode: string;
  nationalNumber: string;
} {
  const cleaned = (value ?? '').trim().replace(/[\s()-]/g, '');
  if (!cleaned) {
    return { dialCode: DEFAULT_DIAL_CODE, nationalNumber: '' };
  }

  // Match longest dial code first (e.g. +971 before +91 / +1)
  const sortedCodes = [...COUNTRY_DIAL_CODES].sort((a, b) => b.code.length - a.code.length);
  for (const entry of sortedCodes) {
    if (cleaned.startsWith(entry.code)) {
      return {
        dialCode: entry.code,
        nationalNumber: cleaned.slice(entry.code.length).replace(/\D/g, ''),
      };
    }
  }

  // Supabase Auth often stores user.phone without the leading "+" (e.g. "919876543210")
  if (!cleaned.startsWith('+')) {
    const digitsOnly = cleaned.replace(/\D/g, '');
    for (const entry of sortedCodes) {
      const codeDigits = entry.code.slice(1);
      if (digitsOnly.startsWith(codeDigits) && digitsOnly.length >= codeDigits.length + 7) {
        return {
          dialCode: entry.code,
          nationalNumber: digitsOnly.slice(codeDigits.length),
        };
      }
    }
  }

  if (cleaned.startsWith('+')) {
    const match = cleaned.match(/^(\+\d{1,3})(\d*)$/);
    if (match) {
      return {
        dialCode: match[1] ?? DEFAULT_DIAL_CODE,
        nationalNumber: (match[2] ?? '').replace(/\D/g, ''),
      };
    }
  }

  return {
    dialCode: DEFAULT_DIAL_CODE,
    nationalNumber: cleaned.replace(/\D/g, '').replace(/^0+/, ''),
  };
}

/**
 * Combines a country dial code and national phone digits into a valid E.164 string.
 * Returns an empty string when no local digits are entered.
 */
export function combineE164Phone(dialCode: string, nationalNumber: string): string {
  const digits = nationalNumber.replace(/\D/g, '').replace(/^0+/, '');
  if (!digits) return '';
  const codeDigits = dialCode.replace(/\D/g, '') || '91';
  return `+${codeDigits}${digits}`;
}
