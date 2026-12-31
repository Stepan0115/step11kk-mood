import { useId, useRef, type KeyboardEvent } from 'react';
import { useI18n } from '../i18n/useI18n';
import { MAX_SCORE, MIN_SCORE, SCORE_LEVELS } from '../lib/score';

interface ScorePickerProps {
  value: number | null;
  onChange: (score: number) => void;
  /** Показывать подсказку «1 — худший день, 10 — лучший». */
  showHint?: boolean;
}

export function ScorePicker({ value, onChange, showHint = true }: ScorePickerProps) {
  const { t, lang } = useI18n();
  const baseId = useId();
  const buttonsRef = useRef<Array<HTMLButtonElement | null>>([]);

  const focusScore = (score: number) => {
    const clamped = Math.min(MAX_SCORE, Math.max(MIN_SCORE, score));
    buttonsRef.current[clamped - MIN_SCORE]?.focus();
    return clamped;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, score: number) => {
    let next: number | null = null;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = score === MAX_SCORE ? MIN_SCORE : score + 1;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = score === MIN_SCORE ? MAX_SCORE : score - 1;
        break;
      case 'Home':
        next = MIN_SCORE;
        break;
      case 'End':
        next = MAX_SCORE;
        break;
      default:
        return;
    }
    event.preventDefault();
    const target = focusScore(next);
    onChange(target);
  };

  const selected = value != null ? SCORE_LEVELS[Math.min(MAX_SCORE, Math.max(MIN_SCORE, value)) - 1] : null;

  return (
    <div className="picker">
      {showHint ? (
        <div className="picker__top">
          <span className="picker__hint">{t('today.hint')}</span>
          <span className="picker__selected" aria-live="polite">
            {selected ? (
              <>
                <span className="emoji picker__selected-emoji" aria-hidden="true">
                  {selected.emoji}
                </span>
                <span>
                  {t('today.selected')}: {selected.score} · {selected[lang]}
                </span>
              </>
            ) : (
              <span className="muted">{t('today.noSelection')}</span>
            )}
          </span>
        </div>
      ) : null}
      <div className="picker__grid" role="radiogroup" aria-label={t('today.pickerGroup')}>
        {SCORE_LEVELS.map((level) => {
          const active = value === level.score;
          return (
            <button
              key={level.score}
              ref={(el) => {
                buttonsRef.current[level.score - MIN_SCORE] = el;
              }}
              id={`${baseId}-${level.score}`}
              type="button"
              role="radio"
              aria-checked={active}
              tabIndex={active || (value == null && level.score === 6) ? 0 : -1}
              aria-label={t('today.emojiAria', { score: level.score, label: level[lang] })}
              className={`score-opt${active ? ' score-opt--active' : ''}`}
              onClick={() => onChange(level.score)}
              onKeyDown={(event) => onKeyDown(event, level.score)}
            >
              <span className="emoji score-opt__emoji" aria-hidden="true">
                {level.emoji}
              </span>
              <span className="score-opt__num mono-num" aria-hidden="true">
                {level.score}
              </span>
              <span className="score-opt__label" aria-hidden="true">
                {level[lang]}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
