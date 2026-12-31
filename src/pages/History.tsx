import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { addMonths } from 'date-fns';
import { ChevronLeft, ChevronRight, CircleAlert, Inbox } from 'lucide-react';
import { useToast } from '../app/ToastContext';
import { useToday } from '../app/useToday';
import { EntryEditor } from '../components/EntryEditor';
import { Modal } from '../components/Modal';
import { useI18n } from '../i18n/useI18n';
import {
  formatFullDate,
  formatLongDate,
  formatMonthYear,
  fromISODate,
  monthGrid,
  shortWeekdays,
  startOfMonthISO,
  toISODate,
} from '../lib/dates';
import { db, deleteEntry } from '../lib/db';
import { scoreLevel } from '../lib/score';
import type { Entry } from '../lib/types';

export function HistoryPage() {
  const { t, lang } = useI18n();
  const { toast } = useToast();
  const today = useToday();
  const entries = useLiveQuery(() => db.entries.toArray(), []);
  const [month, setMonth] = useState(() => startOfMonthISO(today));
  const [selected, setSelected] = useState(today);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const activeByDate = useMemo(() => {
    const map = new Map<string, Entry>();
    for (const entry of entries ?? []) {
      if (!entry.deleted) map.set(entry.date, entry);
    }
    return map;
  }, [entries]);

  const weeks = useMemo(() => monthGrid(month), [month]);
  const weekdays = useMemo(() => shortWeekdays(lang), [lang]);

  const nextMonth = toISODate(addMonths(fromISODate(month), 1));
  const canGoNext = startOfMonthISO(nextMonth) <= today;
  const selectedEntry = selected <= today ? activeByDate.get(selected) : undefined;

  const goPrev = () => setMonth((current) => toISODate(addMonths(fromISODate(current), -1)));
  const goNext = () => {
    if (!canGoNext) return;
    setMonth(nextMonth);
  };
  const goToday = () => {
    setSelected(today);
    setMonth(startOfMonthISO(today));
  };

  const selectDay = (iso: string) => {
    if (iso > today) return;
    setSelected(iso);
    if (iso < month || iso >= toISODate(addMonths(fromISODate(month), 1))) {
      setMonth(startOfMonthISO(iso));
    }
  };

  const onSaved = () => {
    toast(t('history.saved', { date: formatFullDate(selected, lang) }));
  };

  const onConfirmDelete = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteEntry(selected);
      setConfirmOpen(false);
      toast(t('history.deleted', { date: formatFullDate(selected, lang) }));
    } finally {
      setDeleting(false);
    }
  };

  if (entries === undefined) {
    return (
      <div className="page">
        <div className="skeleton skeleton--title" />
        <div className="history-grid">
          <div className="panel">
            <div className="skeleton" style={{ height: 320 }} />
          </div>
          <div className="panel">
            <div className="skeleton" style={{ height: 320 }} />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page">
      <header className="page-head">
        <p className="t-overline muted">{t('history.overline')}</p>
        <h1 className="t-h1">{t('history.title')}</h1>
        <p className="t-body muted page-head__text">{t('history.text')}</p>
      </header>

      <div className="history-grid">
        <section className="panel calendar-panel" aria-label={t('history.overline')}>
          <div className="calendar__top">
            <button type="button" className="icon-btn" onClick={goPrev} aria-label={t('history.prevMonth')}>
              <ChevronLeft className="icon" aria-hidden="true" />
            </button>
            <h2 className="t-h3 calendar__month" aria-live="polite">
              {formatMonthYear(month, lang)}
            </h2>
            <button
              type="button"
              className="icon-btn"
              onClick={goNext}
              disabled={!canGoNext}
              aria-label={t('history.nextMonth')}
            >
              <ChevronRight className="icon" aria-hidden="true" />
            </button>
          </div>
          <div className="calendar__toolbar">
            <span className="t-caption muted">{t('history.hint')}</span>
            <button type="button" className="btn btn--ghost btn--sm" onClick={goToday}>
              {t('history.today')}
            </button>
          </div>

          <div className="calendar" role="grid" aria-label={formatMonthYear(month, lang)}>
            <div className="calendar__row calendar__row--head" role="row">
              {weekdays.map((day) => (
                <span key={day} className="calendar__weekday" role="columnheader">
                  {day}
                </span>
              ))}
            </div>
            {weeks.map((week) => (
              <div className="calendar__row" role="row" key={week[0].iso}>
                {week.map((cell) => {
                  const entry = activeByDate.get(cell.iso);
                  const future = cell.iso > today;
                  const isSelected = cell.iso === selected;
                  const isToday = cell.iso === today;
                  const level = entry ? scoreLevel(entry.score) : null;
                  const aria = level
                    ? t('history.dayAria', { date: formatLongDate(cell.iso, lang), mood: `${level.emoji} ${entry?.score}` })
                    : t('history.dayAriaEmpty', { date: formatLongDate(cell.iso, lang) });
                  return (
                    <button
                      key={cell.iso}
                      type="button"
                      role="gridcell"
                      className={[
                        'cal-day',
                        !cell.inMonth ? 'cal-day--outside' : '',
                        isToday ? 'cal-day--today' : '',
                        isSelected ? 'cal-day--selected' : '',
                        entry ? 'cal-day--filled' : '',
                      ]
                        .filter(Boolean)
                        .join(' ')}
                      onClick={() => selectDay(cell.iso)}
                      disabled={future}
                      aria-label={aria}
                      aria-pressed={isSelected}
                      title={future ? t('history.future') : aria}
                    >
                      <span className="cal-day__num mono-num">{cell.day}</span>
                      {entry && level ? (
                        <span className="cal-day__mood">
                          <span className="emoji cal-day__emoji" aria-hidden="true">
                            {level.emoji}
                          </span>
                          <span className="cal-day__score mono-num" aria-hidden="true">
                            {entry.score}
                          </span>
                        </span>
                      ) : (
                        <span className="cal-day__dot" aria-hidden="true" />
                      )}
                    </button>
                  );
                })}
              </div>
            ))}
          </div>
          <p className="t-caption muted calendar__footnote">
            <CircleAlert className="icon icon--sm" aria-hidden="true" />
            {t('history.future')}
          </p>
        </section>

        <section className="panel day-panel" aria-label={t('history.dayPanel')} aria-live="polite">
          <header className="day-panel__head">
            <div>
              <h2 className="t-h3">{formatLongDate(selected, lang)}</h2>
              <p className="t-caption muted">{formatFullDate(selected, lang)}</p>
            </div>
            {selectedEntry ? (
              <span className="badge">
                <span className="emoji" aria-hidden="true">
                  {scoreLevel(selectedEntry.score).emoji}
                </span>
                {selectedEntry.score} · {scoreLevel(selectedEntry.score)[lang]}
              </span>
            ) : (
              <span className="badge">{t('history.noEntry')}</span>
            )}
          </header>

          {!selectedEntry ? (
            <p className="t-body muted day-panel__empty">
              <Inbox className="icon" aria-hidden="true" />
              {t('history.noEntryText')}
            </p>
          ) : null}

          <EntryEditor
            key={`${selected}:${selectedEntry?.updatedAt ?? 'new'}:${selectedEntry?.deleted ? 'd' : 'a'}:${lang}`}
            date={selected}
            entry={selectedEntry}
            onSaved={onSaved}
            onDelete={selectedEntry ? () => setConfirmOpen(true) : undefined}
          />
        </section>
      </div>

      <Modal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        busy={deleting}
        title={t('history.deleteConfirmTitle')}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setConfirmOpen(false)} disabled={deleting}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn--danger" onClick={() => void onConfirmDelete()} disabled={deleting}>
              {t('common.delete')}
            </button>
          </>
        }
      >
        <p className="t-body">
          {t('history.deleteConfirmText', { date: formatFullDate(selected, lang) })}
        </p>
      </Modal>
    </div>
  );
}
