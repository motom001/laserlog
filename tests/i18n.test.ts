import { describe, expect, it } from 'vitest';
import { LANGUAGES, format, pickLanguage } from '../src/app/i18n';

describe('i18n', () => {
  it('has every key in every language, none empty', () => {
    const keys = Object.keys(LANGUAGES.en).sort();
    for (const texts of Object.values(LANGUAGES)) {
      expect(Object.keys(texts).sort()).toEqual(keys);
      for (const v of Object.values(texts)) expect(v.trim()).not.toBe('');
    }
  });
  it('picks the browser language', () => {
    expect(pickLanguage(['de-AT', 'en'])).toBe('de');
    expect(pickLanguage(['fr-FR', 'en-GB'])).toBe('en');
    expect(pickLanguage(['fr'])).toBe('en');
  });
  it('fills placeholders', () => {
    expect(format('Hi {name}, {n}', { name: 'A', n: 2 })).toBe('Hi A, 2');
  });
});
