import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { addMonths } from 'date-fns';
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarRange,
  ChartColumn,
  ChevronLeft,
  ChevronRight,
  Inbox,
  Minus,
  Smile,
} from 'lucide-react';
import { useToday } from '../app/useToday';
import { Segmented } from '../components/Segmented';
import { useI18n } from '../i18n/useI18n';
import {
  addDaysISO,
  daysBetweenInclusive,
  formatRangeLabel,
  fromISODate,
  toISODate,
} from '../lib/dates';
import { db } from '../lib/db';
import { formatMean, meanEmoji, scoreLevel } from '../lib/score';
import {
  buildChart,
  computeStats,
  getActiveEntries,
  periodRange,
  previousRange,
  type ChartGranularity,
  type DateRange,
  type PeriodType,
} from '../lib/stats';

const PERIODS: PeriodType[] = ['week', 'month', 'all', 'custom'];

const CHART_LABEL_KEYS: Record<ChartGranularity, 'stats.chart.day' | 'stats.chart.week' | 'stats.chart.month'> = {
  day: 'stats.chart.day',
  week: 'stats.chart.week',
  month: 'stats.chart.month',
};

function defaultCustom(today: string): DateRange {
  return { from: addDaysISO(today, -29), to: today };
}

export function StatsPage() {
  const { t, lang } = useI18n();
  const today = useToday();
  const entries = useLiveQuery(() => db.entries.toArray(), []);
  const [period, setPeriod] = useState<PeriodType>('week');
  const [refDate, setRefDate] = useState(today);
  const [custom, setCustom] = useState<DateRange>(() => defaultCustom(today));

  const active = useMemo(() => (entries ? getActiveEntries(entries) : []), [entries]);

  const range = useMemo(
    () => (entries ? periodRange(period, refDate, entries, custom, today) : null),
    [period, refDate, entries, custom, today],
  );

  const prevRange = useMemo(() => (range ? previousRange(period, range) : null), [period, range]);

  const stats = useMemo(
    () => (entries && range ? computeStats(entries, range, prevRange) : null),
    [entries, range, prevRange],
  );

  const chart = useMemo(
    () => (entries && range ? buildChart(entries, range, lang) : null),
    [entries, range, lang],
  );

  const changePeriod = (next: PeriodType) => {
    setPeriod(next);
    setRefDate(today);
    if (next === 'custom') setCustom(defaultCustom(today));
  };

  if (entries === undefined) {
    return (
      <div className="page">
        <div className="skeleton skeleton--title" />
        <div className="panel">
          <div className="skeleton" style={{ height: 200 }} />
        </div>
      </div>
    );
  }

  const hasAny = active.length > 0;

  const canGoNext = (() => {
    if (!range || period === 'all' || !hasAny) return false;
    if (period === 'week') return addDaysISO(range.to, 1) <= today;
    if (period === 'month') return toISODate(addMonths(fromISODate(range.from), 1)) <= today;
    const length = daysBetweenInclusive(range.from, range.to);
    return length > 0 && addDaysISO(range.from, length) <= today;
  })();

  const goPrev = () => {
    if (!range) return;
    if (period === 'week') setRefDate(addDaysISO(range.from, -7));
    else if (period === 'month') setRefDate(toISODate(addMonths(fromISODate(range.from), -1)));
    else if (period === 'custom') {
      const length = daysBetweenInclusive(range.from, range.to);
      if (length > 0) setCustom({ from: addDaysISO(range.from, -length), to: addDaysISO(range.from, -1) });
    }
  };

  const goNext = () => {
    if (!range || !canGoNext) return;
    if (period === 'week') setRefDate(addDaysISO(range.from, 7));
    else if (period === 'month') setRefDate(toISODate(addMonths(fromISODate(range.from), 1)));
    else if (period === 'custom') {
      const length = daysBetweenInclusive(range.from, range.to);
      if (length > 0) setCustom({ from: addDaysISO(range.from, length), to: addDaysISO(range.from, length * 2 - 1) });
    }
  };

  const periodOptions = PERIODS.map((value) => ({
    value,
    label: t(`stats.period.${value}` as const),
  }));

  return (
    <div className="page">
      <header className="page-head">
        <p className="t-overline muted">{t('stats.overline')}</p>
        <h1 className="t-h1">{t('stats.title')}</h1>
        <p className="t-body muted page-head__text">{t('stats.text')}</p>
      </header>

      {!hasAny ? (
        <section className="panel empty">
          <ChartColumn className="icon icon--lg" aria-hidden="true" />
          <h2 className="t-h3">{t('stats.emptyAllTitle')}</h2>
          <p className="t-body muted empty__text">{t('stats.emptyAllText')}</p>
          <Link to="/" className="btn btn--primary">
            <Smile className="icon icon--sm" aria-hidden="true" />
            {t('stats.emptyCta')}
          </Link>
        </section>
      ) : (
        <>
          <div className="stats-controls">
            <Segmented<PeriodType>
              value={period}
              options={periodOptions}
              onChange={changePeriod}
              ariaLabel={t('stats.periodsAria')}
              fill
            />

            {period === 'custom' ? (
              <div className="custom-range">
                <label className="field">
                  <span className="field__label">{t('stats.customFrom')}</span>
                  <input
                    className="input"
                    type="date"
                    value={custom.from}
                    max={today}
                    onChange={(event) => {
                      const from = event.target.value;
                      if (from) setCustom((prev) => ({ ...prev, from }));
                    }}
                    aria-label={t('stats.customFrom')}
                  />
                </label>
                <label className="field">
                  <span className="field__label">{t('stats.customTo')}</span>
                  <input
                    className="input"
                    type="date"
                    value={custom.to}
                    max={today}
                    onChange={(event) => {
                      const to = event.target.value;
                      if (to) setCustom((prev) => ({ ...prev, to }));
                    }}
                    aria-label={t('stats.customTo')}
                  />
                </label>
              </div>
            ) : null}

            {range ? (
              <div className="period-nav">
                {period !== 'all' ? (
                  <button type="button" className="icon-btn" onClick={goPrev} aria-label={t('stats.prev')}>
                    <ChevronLeft className="icon" aria-hidden="true" />
                  </button>
                ) : null}
                <span className="period-nav__label t-label" aria-live="polite">
                  <CalendarRange className="icon icon--sm" aria-hidden="true" />
                  {formatRangeLabel(range.from, range.to, lang)}
                </span>
                {period !== 'all' ? (
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={goNext}
                    disabled={!canGoNext}
                    aria-label={t('stats.next')}
                  >
                    <ChevronRight className="icon" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ) : null}
          </div>

          {!stats || !chart || !range ? (
            <section className="panel empty">
              <Inbox className="icon icon--lg" aria-hidden="true" />
              <h2 className="t-h3">{t('stats.emptyTitle')}</h2>
              <p className="t-body muted empty__text">{t('stats.emptyText')}</p>
              <Link to="/" className="btn btn--primary">
                <Smile className="icon icon--sm" aria-hidden="true" />
                {t('stats.emptyCta')}
              </Link>
            </section>
          ) : stats.count === 0 ? (
            <section className="panel empty">
              <Inbox className="icon icon--lg" aria-hidden="true" />
              <h2 className="t-h3">{t('stats.emptyTitle')}</h2>
              <p className="t-body muted empty__text">{t('stats.emptyText')}</p>
              <Link to="/" className="btn btn--primary">
                <Smile className="icon icon--sm" aria-hidden="true" />
                {t('stats.emptyCta')}
              </Link>
            </section>
          ) : (
            <StatsContent stats={stats} chart={chart} />
          )}
        </>
      )}
    </div>
  );
}

interface StatsContentProps {
  stats: NonNullable<ReturnType<typeof computeStats>>;
  chart: NonNullable<ReturnType<typeof buildChart>>;
}

function StatsContent({ stats, chart }: StatsContentProps) {
  const { t, lang } = useI18n();
  const { mean, count, totalDays, distribution, delta, previousMean } = stats;

  const deltaRounded = delta == null ? null : Math.round(delta * 10) / 10;
  const deltaText =
    deltaRounded == null
      ? t('stats.deltaNone')
      : deltaRounded === 0
        ? t('stats.deltaSame')
        : deltaRounded > 0
          ? t('stats.deltaUp', { delta: formatMean(deltaRounded, lang) })
          : t('stats.deltaDown', { delta: formatMean(Math.abs(deltaRounded), lang) });
  const DeltaIcon = deltaRounded == null || deltaRounded === 0 ? Minus : deltaRounded > 0 ? ArrowUpRight : ArrowDownRight;

  const buckets = chart.buckets;
  const labelStep = Math.max(1, Math.ceil(buckets.length / 14));
  const maxCount = Math.max(1, ...distribution.slice(1));

  return (
    <div className="stats-grid">
      <section className="panel stats-hero">
        <div className="stats-hero__main">
          <span className="stats-hero__emoji emoji" aria-hidden="true">
            {meanEmoji(mean)}
          </span>
          <div>
            <p className="t-overline muted">{t('stats.avgTitle')}</p>
            <p className="stats-hero__value">
              <span className="mono-num">{formatMean(mean, lang)}</span>
              <span className="stats-hero__of">{t('stats.ofTen')}</span>
            </p>
            <p className="t-body muted">{t('stats.filled', { count, total: totalDays })}</p>
          </div>
        </div>
        <div className={`stats-delta${deltaRounded == null ? ' stats-delta--none' : deltaRounded > 0 ? ' stats-delta--up' : deltaRounded < 0 ? ' stats-delta--down' : ''}`}>
          <DeltaIcon className="icon icon--sm" aria-hidden="true" />
          <span>{deltaText}</span>
          {previousMean != null ? (
            <span className="t-caption muted stats-delta__prev">
              {formatMean(previousMean, lang)}
            </span>
          ) : null}
        </div>
      </section>

      {buckets.length > 0 ? (
        <section className="panel stats-chart">
          <div className="spread">
            <h2 className="t-h3">{t('stats.chartTitle')}</h2>
            <span className="badge">{t(CHART_LABEL_KEYS[chart.granularity])}</span>
          </div>
          <div className="chart-scroll">
            <div className={`chart chart--${chart.granularity}`} role="list" aria-label={t('stats.chartTitle')}>
              {buckets.map((bucket, index) => {
                const valueText =
                  bucket.value == null
                    ? t('stats.chartAriaEmpty', { label: bucket.fullLabel })
                    : t('stats.chartAria', { label: bucket.fullLabel, value: formatMean(bucket.value, lang) });
                const showLabel = index % labelStep === 0;
                return (
                  <div className="chart__col" role="listitem" key={bucket.key}>
                    <div className="chart__plot">
                      <div
                        className={`chart__bar${bucket.value == null ? ' chart__bar--empty' : ''}`}
                        style={
                          bucket.value == null
                            ? undefined
                            : { height: `${Math.max(4, Math.min(100, (bucket.value / 10) * 100))}%` }
                        }
                        role="img"
                        aria-label={valueText}
                        title={`${bucket.fullLabel} — ${valueText}`}
                      >
                        {bucket.value != null && bucket.count > 0 ? (
                          <span className="chart__tip mono-num" aria-hidden="true">
                            {formatMean(bucket.value, lang)}
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <span className="chart__label t-caption" aria-hidden="true">
                      {showLabel ? bucket.label : '\u00a0'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : null}

      <section className="panel stats-dist">
        <h2 className="t-h3">{t('stats.distTitle')}</h2>
        <ul className="dist">
          {Array.from({ length: 10 }, (_, index) => 10 - index).map((score) => {
            const level = scoreLevel(score);
            const value = distribution[score] ?? 0;
            return (
              <li className="dist__row" key={score} aria-label={t('stats.distRow', { score, count: value })}>
                <span className="emoji dist__emoji" aria-hidden="true">
                  {level.emoji}
                </span>
                <span className="dist__score mono-num" aria-hidden="true">
                  {score}
                </span>
                <span className="dist__label t-caption" aria-hidden="true">
                  {level[lang]}
                </span>
                <span className="dist__track" aria-hidden="true">
                  <span
                    className="dist__bar"
                    style={{ width: value === 0 ? '0%' : `${Math.max(4, (value / maxCount) * 100)}%` }}
                  />
                </span>
                <span className="dist__count mono-num" aria-hidden="true">
                  {value}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
