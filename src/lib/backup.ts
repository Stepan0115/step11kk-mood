import { formatLongDate, formatRangeLabel, isValidISODate, parseRuDate } from './dates';
import { formatMean, isValidScore, MAX_SCORE, MIN_SCORE, scoreLevel } from './score';
import {
  isDensity,
  isLanguage,
  isThemeMode,
  isValidReminderTime,
} from './settings';
import { computeStats, getActiveEntries, type DateRange } from './stats';
import type { Density, Entry, ImportMode, Language, Settings, ThemeMode } from './types';

export const BACKUP_APP = 'step11kk-mood';
export const BACKUP_VERSION = 1;
export const MAX_NOTE_LENGTH = 2000;

export interface ImportEntry {
  date: string;
  score: number;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export type ImportProblemCode =
  | 'empty'
  | 'invalid_json'
  | 'invalid_format'
  | 'invalid_date'
  | 'invalid_score'
  | 'no_entries';

export interface ImportProblem {
  /** Номер строки/записи (1-based); 0 — проблема всего файла. */
  row: number;
  code: ImportProblemCode;
  detail?: string;
}

export interface BackupSettings {
  theme?: ThemeMode;
  density?: Density;
  language?: Language;
  reminderEnabled?: boolean;
  reminderTime?: string;
}

export interface ParsedBackup {
  entries: ImportEntry[];
  settings?: BackupSettings;
  problems: ImportProblem[];
}

function nowISO(now: Date): string {
  return now.toISOString();
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeNote(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').slice(0, MAX_NOTE_LENGTH);
}

function validTimestamp(value: unknown, fallback: string): string {
  if (typeof value === 'string' && value && !Number.isNaN(Date.parse(value))) {
    return new Date(value).toISOString();
  }
  return fallback;
}

/** Оставляет по одной записи на дату — побеждает последняя в файле. */
function dedupeByDate(entries: ImportEntry[]): ImportEntry[] {
  const map = new Map<string, ImportEntry>();
  for (const entry of entries) map.set(entry.date, entry);
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date));
}

// ============================== JSON ==============================

function pickBackupSettings(settings: Settings): BackupSettings {
  return {
    theme: settings.theme,
    density: settings.density,
    language: settings.language,
    reminderEnabled: settings.reminderEnabled,
    reminderTime: settings.reminderTime,
  };
}

export function buildJSONBackup(entries: Entry[], settings?: Settings, now: Date = new Date()): string {
  const payload = {
    app: BACKUP_APP,
    schemaVersion: BACKUP_VERSION,
    exportedAt: nowISO(now),
    entries: getActiveEntries(entries).map(({ date, score, note, createdAt, updatedAt }) => ({
      date,
      score,
      note,
      createdAt,
      updatedAt,
    })),
    ...(settings ? { settings: pickBackupSettings(settings) } : {}),
  };
  return JSON.stringify(payload, null, 2);
}

function parseSettings(raw: unknown): BackupSettings | undefined {
  if (!isRecord(raw)) return undefined;
  const result: BackupSettings = {};
  if (isThemeMode(raw.theme)) result.theme = raw.theme;
  if (isDensity(raw.density)) result.density = raw.density;
  if (isLanguage(raw.language)) result.language = raw.language;
  if (typeof raw.reminderEnabled === 'boolean') result.reminderEnabled = raw.reminderEnabled;
  if (isValidReminderTime(raw.reminderTime)) result.reminderTime = raw.reminderTime;
  return Object.keys(result).length ? result : undefined;
}

export function parseJSONBackup(text: string, now: Date = new Date()): ParsedBackup {
  const stamp = nowISO(now);
  const trimmed = text.replace(/^\uFEFF/, '').trim();
  if (!trimmed) return { entries: [], problems: [{ row: 0, code: 'empty' }] };

  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch {
    return { entries: [], problems: [{ row: 0, code: 'invalid_json' }] };
  }

  let rawEntries: unknown[] | null = null;
  let rawSettings: unknown;
  if (Array.isArray(data)) {
    rawEntries = data;
  } else if (isRecord(data) && Array.isArray(data.entries)) {
    rawEntries = data.entries;
    rawSettings = data.settings;
  }
  if (!rawEntries) return { entries: [], problems: [{ row: 0, code: 'invalid_format' }] };

  const problems: ImportProblem[] = [];
  const parsed: ImportEntry[] = [];

  rawEntries.forEach((raw, index) => {
    const row = index + 1;
    if (!isRecord(raw)) {
      problems.push({ row, code: 'invalid_format' });
      return;
    }
    const dateRaw = typeof raw.date === 'string' ? raw.date.trim() : '';
    const date = isValidISODate(dateRaw) ? dateRaw : parseRuDate(dateRaw);
    if (!date) {
      problems.push({ row, code: 'invalid_date', detail: dateRaw || undefined });
      return;
    }
    const scoreNum =
      typeof raw.score === 'number'
        ? raw.score
        : typeof raw.score === 'string' && /^\d+$/.test(raw.score.trim())
          ? Number(raw.score.trim())
          : NaN;
    if (!isValidScore(scoreNum)) {
      problems.push({ row, code: 'invalid_score', detail: String(raw.score ?? '') });
      return;
    }
    parsed.push({
      date,
      score: scoreNum,
      note: normalizeNote(raw.note),
      createdAt: validTimestamp(raw.createdAt, stamp),
      updatedAt: validTimestamp(raw.updatedAt, stamp),
    });
  });

  const entries = dedupeByDate(parsed);
  if (entries.length === 0 && problems.length === 0) {
    problems.push({ row: 0, code: 'no_entries' });
  }
  return { entries, settings: parseSettings(rawSettings), problems };
}

// ============================== CSV ==============================

function csvEscape(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

/** CSV с BOM (для Excel), разделитель — запятая, переводы строк CRLF. */
export function buildCSV(entries: Entry[]): string {
  const lines = ['date,score,note'];
  for (const entry of getActiveEntries(entries)) {
    lines.push(`${entry.date},${entry.score},${csvEscape(entry.note)}`);
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

function detectDelimiter(text: string): string {
  let commas = 0;
  let semicolons = 0;
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === '\n' || ch === '\r')) break;
    else if (!inQuotes && ch === ',') commas += 1;
    else if (!inQuotes && ch === ';') semicolons += 1;
  }
  return semicolons > commas ? ';' : ',';
}

function parseDelimited(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;
  const pushRow = () => {
    row.push(field);
    field = '';
    if (row.some((cell) => cell.trim() !== '')) rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
    } else if (ch === '"' && field === '') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      pushRow();
    } else {
      field += ch;
    }
  }
  if (field !== '' || row.length > 0) pushRow();
  return rows;
}

const HEADER_ALIASES = {
  date: ['date', 'дата', 'день'],
  score: ['score', 'оценка', 'балл', 'rating', 'mood'],
  note: ['note', 'заметка', 'комментарий', 'comment', 'заметки'],
};

function headerIndex(header: string[], aliases: string[]): number {
  return header.findIndex((cell) => aliases.includes(cell.trim().toLowerCase()));
}

export interface ParseOptions {
  now?: Date;
}

export function parseCSV(text: string, options: ParseOptions = {}): ParsedBackup {
  const now = options.now ?? new Date();
  const stamp = nowISO(now);
  const clean = text.replace(/^\uFEFF/, '');
  if (!clean.trim()) return { entries: [], problems: [{ row: 0, code: 'empty' }] };

  const delimiter = detectDelimiter(clean);
  const rows = parseDelimited(clean, delimiter);
  if (rows.length === 0) return { entries: [], problems: [{ row: 0, code: 'empty' }] };

  let dateCol = 0;
  let scoreCol = 1;
  let noteCol = 2;
  let startRow = 0;

  const first = rows[0];
  const firstCell = (first[0] ?? '').trim().toLowerCase();
  const secondCell = (first[1] ?? '').trim().toLowerCase();
  const looksLikeHeader =
    HEADER_ALIASES.date.includes(firstCell) ||
    HEADER_ALIASES.score.includes(secondCell) ||
    (first.length > 1 && !/^\d/.test(secondCell) && secondCell !== '');
  if (looksLikeHeader) {
    const d = headerIndex(first, HEADER_ALIASES.date);
    const s = headerIndex(first, HEADER_ALIASES.score);
    const n = headerIndex(first, HEADER_ALIASES.note);
    dateCol = d >= 0 ? d : 0;
    scoreCol = s >= 0 ? s : 1;
    noteCol = n;
    startRow = 1;
  }

  const problems: ImportProblem[] = [];
  const parsed: ImportEntry[] = [];

  for (let r = startRow; r < rows.length; r += 1) {
    const row = rows[r];
    const rowNumber = r + 1;
    const dateRaw = (row[dateCol] ?? '').trim();
    const date = isValidISODate(dateRaw) ? dateRaw : parseRuDate(dateRaw);
    if (!date) {
      problems.push({ row: rowNumber, code: 'invalid_date', detail: dateRaw || undefined });
      continue;
    }
    const scoreRaw = (row[scoreCol] ?? '').trim().replace(',', '.');
    const scoreNum = /^\d+(\.0+)?$/.test(scoreRaw) ? Number(scoreRaw) : NaN;
    if (!isValidScore(scoreNum)) {
      problems.push({ row: rowNumber, code: 'invalid_score', detail: rawScore(row[scoreCol]) });
      continue;
    }
    const note = noteCol >= 0 ? normalizeNote(row[noteCol] ?? '') : '';
    parsed.push({ date, score: scoreNum, note, createdAt: stamp, updatedAt: stamp });
  }

  const entries = dedupeByDate(parsed);
  if (entries.length === 0 && problems.length === 0) {
    problems.push({ row: 0, code: 'no_entries' });
  }
  return { entries, problems };
}

function rawScore(value: string | undefined): string {
  return (value ?? '').trim();
}

export function parseImportFile(text: string, fileName: string, now: Date = new Date()): ParsedBackup {
  const lower = fileName.toLowerCase();
  if (lower.endsWith('.json')) return parseJSONBackup(text, now);
  if (lower.endsWith('.csv')) return parseCSV(text, { now });
  // Неизвестное расширение — пробуем определить по содержимому.
  const trimmed = text.replace(/^\uFEFF/, '').trimStart();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) return parseJSONBackup(text, now);
  return parseCSV(text, { now });
}

// ============================== План импорта ==============================

export interface ImportPlan {
  mode: ImportMode;
  added: ImportEntry[];
  updated: ImportEntry[];
  unchanged: ImportEntry[];
  /** Даты, которые будут удалены (только режим replace). */
  removed: string[];
  /** Итоговые активные записи для записи в БД. */
  toPut: Entry[];
  /** Надгробия для удалённых при replace записей. */
  toTombstone: Entry[];
}

export function planImport(
  existing: Entry[],
  incoming: ImportEntry[],
  mode: ImportMode,
  now: Date = new Date(),
): ImportPlan {
  const stamp = nowISO(now);
  const existingByDate = new Map(existing.map((entry) => [entry.date, entry]));
  const incomingSorted = dedupeByDate(incoming);
  const incomingDates = new Set(incomingSorted.map((entry) => entry.date));

  const plan: ImportPlan = {
    mode,
    added: [],
    updated: [],
    unchanged: [],
    removed: [],
    toPut: [],
    toTombstone: [],
  };

  const makeEntry = (inc: ImportEntry, prev?: Entry): Entry => ({
    date: inc.date,
    score: inc.score,
    note: inc.note,
    createdAt: prev?.createdAt ?? inc.createdAt ?? stamp,
    updatedAt: stamp,
    deleted: false,
  });

  for (const inc of incomingSorted) {
    const prev = existingByDate.get(inc.date);
    if (mode === 'replace') {
      if (!prev || prev.deleted) {
        plan.added.push(inc);
        plan.toPut.push(makeEntry(inc, prev));
      } else if (prev.score !== inc.score || prev.note !== inc.note) {
        plan.updated.push(inc);
        plan.toPut.push(makeEntry(inc, prev));
      } else {
        plan.unchanged.push(inc);
      }
      continue;
    }
    // merge
    if (!prev) {
      plan.added.push(inc);
      plan.toPut.push(makeEntry(inc));
    } else if (prev.deleted || prev.score !== inc.score || prev.note !== inc.note) {
      plan.updated.push(inc);
      plan.toPut.push(makeEntry(inc, prev));
    } else {
      plan.unchanged.push(inc);
    }
  }

  if (mode === 'replace') {
    for (const entry of existing) {
      if (entry.deleted) continue;
      if (!incomingDates.has(entry.date)) {
        plan.removed.push(entry.date);
        plan.toTombstone.push({ ...entry, deleted: true, updatedAt: stamp });
      }
    }
    plan.removed.sort();
  }

  return plan;
}

// ============================== Markdown-отчёт ==============================

function escapeMd(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');
}

const REPORT_TEXT = {
  ru: {
    title: 'Дневник настроения — отчёт',
    period: 'Период',
    average: 'Средняя оценка',
    filled: 'Заполнено дней',
    of: 'из',
    distribution: 'Распределение оценок',
    colScore: 'Оценка',
    colEmoji: 'Эмодзи',
    colMood: 'Настроение',
    colDays: 'Дней',
    byDays: 'Записи по дням',
    colDate: 'Дата',
    colNote: 'Заметка',
    noEntries: 'За выбранный период записей нет.',
    generated: 'Сформировано',
    scoreOf: 'из 10',
  },
  en: {
    title: 'Mood diary — report',
    period: 'Period',
    average: 'Average score',
    filled: 'Days filled',
    of: 'of',
    distribution: 'Score distribution',
    colScore: 'Score',
    colEmoji: 'Emoji',
    colMood: 'Mood',
    colDays: 'Days',
    byDays: 'Entries by day',
    colDate: 'Date',
    colNote: 'Note',
    noEntries: 'No entries for the selected period.',
    generated: 'Generated',
    scoreOf: 'out of 10',
  },
} as const;

/** Человекочитаемый отчёт за период (Markdown; печатается в PDF из браузера). */
export function buildMarkdownReport(
  entries: Entry[],
  range: DateRange,
  lang: Language,
  now: Date = new Date(),
): string {
  const t = REPORT_TEXT[lang];
  const stats = computeStats(entries, range, null);
  const active = getActiveEntries(entries).filter((e) => e.date >= range.from && e.date <= range.to);
  const lines: string[] = [];

  lines.push(`# ${t.title} · Step11kk Mood`, '');
  lines.push(`**${t.period}:** ${formatRangeLabel(range.from, range.to, lang)}  `);
  if (stats.mean != null) {
    const rounded = scoreLevel(Math.round(stats.mean));
    lines.push(
      `**${t.average}:** ${formatMean(stats.mean, lang)} ${t.scoreOf} (${rounded.emoji} ${rounded[lang]})  `,
    );
  }
  lines.push(`**${t.filled}:** ${stats.count} ${t.of} ${stats.totalDays}  `);
  lines.push(`**${t.generated}:** ${formatLongDate(now.toISOString().slice(0, 10), lang)}, ${now.toTimeString().slice(0, 5)}`, '');

  if (active.length === 0) {
    lines.push(t.noEntries, '');
    return lines.join('\n');
  }

  lines.push(`## ${t.distribution}`, '');
  lines.push(`| ${t.colScore} | ${t.colEmoji} | ${t.colMood} | ${t.colDays} |`);
  lines.push('|---:|:---:|---|---:|');
  for (let score = MAX_SCORE; score >= MIN_SCORE; score -= 1) {
    const level = scoreLevel(score);
    lines.push(`| ${score} | ${level.emoji} | ${level[lang]} | ${stats.distribution[score]} |`);
  }
  lines.push('');

  lines.push(`## ${t.byDays}`, '');
  lines.push(`| ${t.colDate} | ${t.colScore} | ${t.colNote} |`);
  lines.push('|---|---:|---|');
  for (const entry of active) {
    const level = scoreLevel(entry.score);
    lines.push(
      `| ${formatLongDate(entry.date, lang)} | ${entry.score} ${level.emoji} ${level[lang]} | ${escapeMd(entry.note)} |`,
    );
  }
  lines.push('');
  return lines.join('\n');
}
