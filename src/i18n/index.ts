import type { Language } from '../lib/types';
import { en } from './en';
import { ru, type Dictionary, type TranslationKey } from './ru';

const DICTS: Record<Language, Dictionary> = { ru, en };

export type TranslateParams = Record<string, string | number>;

export function translate(lang: Language, key: TranslationKey, params?: TranslateParams): string {
  const template = DICTS[lang][key] ?? ru[key] ?? key;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match,
  );
}

export function formatDateTime(iso: string, lang: Language): string {
  try {
    return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-GB', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return '';
  }
}

export type { TranslationKey };
