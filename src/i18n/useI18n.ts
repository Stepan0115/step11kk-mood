import { useMemo } from 'react';
import { useSettings } from '../app/SettingsContext';
import type { Language } from '../lib/types';
import { translate, type TranslateParams, type TranslationKey } from './index';

export interface I18n {
  lang: Language;
  t: (key: TranslationKey, params?: TranslateParams) => string;
}

/** Перевод с языком из настроек приложения. */
export function useI18n(): I18n {
  const { settings } = useSettings();
  const lang: Language = settings?.language ?? 'ru';
  return useMemo<I18n>(
    () => ({
      lang,
      t: (key, params) => translate(lang, key, params),
    }),
    [lang],
  );
}
