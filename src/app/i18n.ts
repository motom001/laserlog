// UI texts. English is the base language, German the first translation.
// Every language must define every key (checked by tests/i18n.test.ts).
// The texts of each language are in src/app/lang/.

import { en, type Texts } from './lang/en';
import { de } from './lang/de';

export type { Texts };
export type TextKey = keyof Texts;

export const LANGUAGES = { en, de } as const;
export type Lang = keyof typeof LANGUAGES;

export function pickLanguage(preferred: readonly string[]): Lang {
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0];
    if (base in LANGUAGES) return base as Lang;
  }
  return 'en';
}

export function format(text: string, vars: Record<string, string | number> = {}): string {
  return text.replace(/\{(\w+)\}/g, (_, k: string) => (k in vars ? String(vars[k]) : `{${k}}`));
}
