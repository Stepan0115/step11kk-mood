import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { BadgeCheck, NotebookPen, Pencil } from 'lucide-react';
import { useAppSettings } from '../app/SettingsContext';
import { useToast } from '../app/ToastContext';
import { useToday } from '../app/useToday';
import { EntryEditor } from '../components/EntryEditor';
import { useI18n } from '../i18n/useI18n';
import { formatLongDate } from '../lib/dates';
import { db } from '../lib/db';
import { scoreLevel } from '../lib/score';

export function TodayPage() {
  const { t, lang } = useI18n();
  const settings = useAppSettings();
  const { toast } = useToast();
  const today = useToday();
  const entries = useLiveQuery(() => db.entries.toArray(), []);
  const [editing, setEditing] = useState(false);

  const entry = entries?.find((item) => item.date === today && !item.deleted);
  const showView = Boolean(entry) && !editing;

  const onSaved = (updated: boolean) => {
    toast(t(updated ? 'today.updated' : 'today.saved'));
    setEditing(false);
  };

  if (entries === undefined) {
    return (
      <div className="page">
        <div className="skeleton skeleton--title" />
        <div className="panel stack">
          <div className="skeleton" style={{ height: 220 }} />
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-head">
        <p className="t-overline muted">{t('today.overline')}</p>
        <h1 className="t-h1">{showView ? t('today.titleSaved') : t('today.titleNew')}</h1>
        <p className="t-body muted">{formatLongDate(today, lang)}</p>
      </header>

      {showView && entry ? (
        <section className="panel today-view" aria-live="polite">
          <div className="today-view__main">
            <span className="today-view__emoji emoji" aria-hidden="true">
              {scoreLevel(entry.score).emoji}
            </span>
            <div className="today-view__info">
              <span className="today-view__score mono-num">
                {t('today.scoreOf', { score: entry.score })}
              </span>
              <span className="today-view__label">{scoreLevel(entry.score)[lang]}</span>
              <span className="badge today-view__badge">
                <BadgeCheck className="icon icon--sm" aria-hidden="true" />
                {t('today.badgeSaved')}
              </span>
            </div>
          </div>

          {entry.note ? (
            <div className="today-view__note">
              <div className="row today-view__note-head">
                <NotebookPen className="icon icon--sm" aria-hidden="true" />
                <h2 className="t-label">{t('today.noteTitle')}</h2>
              </div>
              <p className="today-view__note-text">{entry.note}</p>
            </div>
          ) : null}

          <div className="today-view__foot">
            <span className="t-caption muted">{t('today.hint')}</span>
            <button type="button" className="btn btn--ghost" onClick={() => setEditing(true)}>
              <Pencil className="icon icon--sm" aria-hidden="true" />
              {t('today.edit')}
            </button>
          </div>
        </section>
      ) : (
        <section className="panel">
          <EntryEditor
            key={`${today}:${entry?.updatedAt ?? 'new'}:${settings.language}`}
            date={today}
            entry={entry}
            onSaved={onSaved}
            onCancel={entry ? () => setEditing(false) : undefined}
          />
        </section>
      )}
    </div>
  );
}
