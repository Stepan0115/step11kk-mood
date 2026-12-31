import type { Language } from './types';

export const MIN_SCORE = 1;
export const MAX_SCORE = 10;

export interface ScoreLevel {
  score: number;
  emoji: string;
  ru: string;
  en: string;
}

/** Шкала 1–10: эмодзи и подписи. 1 — худший день, 10 — лучший. */
export const SCORE_LEVELS: ScoreLevel[] = [
  { score: 1, emoji: '😭', ru: 'Очень тяжело', en: 'Terrible' },
  { score: 2, emoji: '😢', ru: 'Тяжело', en: 'Very hard' },
  { score: 3, emoji: '😞', ru: 'Плохо', en: 'Bad' },
  { score: 4, emoji: '😕', ru: 'Так себе', en: 'Meh' },
  { score: 5, emoji: '😐', ru: 'Нейтрально', en: 'Neutral' },
  { score: 6, emoji: '🙂', ru: 'Неплохо', en: 'Okay' },
  { score: 7, emoji: '😊', ru: 'Хорошо', en: 'Good' },
  { score: 8, emoji: '😄', ru: 'Очень хорошо', en: 'Very good' },
  { score: 9, emoji: '😁', ru: 'Отлично', en: 'Great' },
  { score: 10, emoji: '🤩', ru: 'Лучший день', en: 'Best day' },
];

export function isValidScore(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= MIN_SCORE && value <= MAX_SCORE;
}

export function clampScore(value: number): number {
  return Math.min(MAX_SCORE, Math.max(MIN_SCORE, Math.round(value)));
}

export function scoreLevel(score: number): ScoreLevel {
  return SCORE_LEVELS[clampScore(score) - 1];
}

export function scoreLabel(score: number, lang: Language): string {
  return scoreLevel(score)[lang];
}

/** Эмодзи для среднего значения: округляем до ближайшей оценки шкалы. */
export function meanEmoji(mean: number | null | undefined): string {
  if (mean == null || Number.isNaN(mean)) return '—';
  return scoreLevel(clampScore(mean)).emoji;
}

export function meanScore(mean: number | null | undefined): number | null {
  if (mean == null || Number.isNaN(mean)) return null;
  return clampScore(mean);
}

/** Среднее с одним знаком после запятой в локали. */
export function formatMean(mean: number | null | undefined, lang: Language): string {
  if (mean == null || Number.isNaN(mean)) return '—';
  return new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-GB', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(mean);
}

export function formatSigned(value: number, lang: Language): string {
  const abs = new Intl.NumberFormat(lang === 'ru' ? 'ru-RU' : 'en-GB', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(Math.abs(value));
  const sign = value > 0 ? '+' : value < 0 ? '−' : '±';
  return `${sign}${abs}`;
}
