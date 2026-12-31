import { useState, type FormEvent, type ReactNode } from 'react';
import { CircleAlert, Save, Trash2 } from 'lucide-react';
import { useI18n } from '../i18n/useI18n';
import { MAX_NOTE_LENGTH } from '../lib/backup';
import { saveEntry } from '../lib/db';
import type { Entry } from '../lib/types';
import type { TranslationKey } from '../i18n';
import { ScorePicker } from './ScorePicker';

interface EntryEditorProps {
  date: string;
  entry?: Entry;
  onSaved: (updated: boolean) => void;
  onDelete?: () => void;
  onCancel?: () => void;
  /** Дополнительные кнопки слева от «Сохранить». */
  leading?: ReactNode;
}

const SAVE_ERROR_KEYS: Record<string, TranslationKey> = {
  invalid_date: 'errors.invalid_date',
  future_date: 'errors.future_date',
  invalid_score: 'errors.invalid_score',
};

export function EntryEditor({ date, entry, onSaved, onDelete, onCancel, leading }: EntryEditorProps) {
  const { t } = useI18n();
  const [score, setScore] = useState<number | null>(entry?.score ?? null);
  const [note, setNote] = useState(entry?.note ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (score == null || saving) return;
    setSaving(true);
    setError(null);
    try {
      await saveEntry(date, score, note);
      onSaved(Boolean(entry));
    } catch (err) {
      const code = err instanceof Error ? err.message : '';
      const key = SAVE_ERROR_KEYS[code] ?? 'errors.generic';
      setError(t(key));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="editor" onSubmit={onSubmit} noValidate>
      <ScorePicker value={score} onChange={setScore} />

      <div className="field">
        <label className="field__label" htmlFor={`note-${date}`}>
          {t('today.noteLabel')}
        </label>
        <textarea
          id={`note-${date}`}
          className="textarea"
          rows={4}
          maxLength={MAX_NOTE_LENGTH}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t('today.notePlaceholder')}
        />
        <div className="field__meta">
          {error ? (
            <span className="inline-error" role="alert">
              <CircleAlert className="icon icon--sm" aria-hidden="true" />
              {error}
            </span>
          ) : (
            <span />
          )}
          <span className="t-caption muted mono-num">
            {t('today.noteChars', { count: note.length, max: MAX_NOTE_LENGTH })}
          </span>
        </div>
      </div>

      <div className="editor__actions">
        <div className="row">
          {leading}
          {onDelete ? (
            <button type="button" className="btn btn--danger" onClick={onDelete} disabled={saving}>
              <Trash2 className="icon icon--sm" aria-hidden="true" />
              {t('history.delete')}
            </button>
          ) : null}
          {onCancel ? (
            <button type="button" className="btn btn--ghost" onClick={onCancel} disabled={saving}>
              {t('today.cancelEdit')}
            </button>
          ) : null}
        </div>
        <button type="submit" className="btn btn--primary" disabled={score == null || saving}>
          <Save className="icon icon--sm" aria-hidden="true" />
          {entry ? t('today.saveChanges') : t('today.save')}
        </button>
      </div>
    </form>
  );
}
