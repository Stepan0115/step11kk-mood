import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  BellRing,
  CalendarCheck,
  Check,
  CircleAlert,
  Clock,
  Sparkles,
  Smile,
  Target,
} from 'lucide-react';
import { useAppSettings, useSettings } from '../app/SettingsContext';
import { useI18n } from '../i18n/useI18n';
import { Brand } from '../components/Brand';
import { Segmented } from '../components/Segmented';
import { requestNotificationPermission, getNotificationPermission, type PermissionState } from '../lib/notify';
import { DEFAULT_REMINDER_TIME, isValidReminderTime } from '../lib/settings';
import type { Language } from '../lib/types';

const TOTAL_STEPS = 3;

const PERMISSION_KEYS = {
  granted: 'onboarding.reminder.notifyGranted',
  denied: 'onboarding.reminder.notifyDenied',
  default: 'onboarding.reminder.notifyDefault',
  unsupported: 'onboarding.reminder.notifyDenied',
} as const;

export function OnboardingPage() {
  const { t } = useI18n();
  const { updateSettings } = useSettings();
  const settings = useAppSettings();
  const navigate = useNavigate();

  const [step, setStep] = useState(0);
  const [time, setTime] = useState(() => (isValidReminderTime(settings.reminderTime) ? settings.reminderTime : DEFAULT_REMINDER_TIME));
  const [perm, setPerm] = useState<PermissionState | null>(null);
  const [busy, setBusy] = useState(false);
  const [allowError, setAllowError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void getNotificationPermission().then((state) => {
      if (!cancelled) setPerm(state);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const onLanguage = (next: Language) => {
    void updateSettings({ language: next });
  };

  const onTime = (value: string) => {
    setTime(value);
    if (isValidReminderTime(value)) void updateSettings({ reminderTime: value });
  };

  const onAllow = async () => {
    setBusy(true);
    setAllowError(null);
    try {
      const state = await requestNotificationPermission();
      setPerm(state);
    } catch (err) {
      setAllowError(t('onboarding.allowError', { error: err instanceof Error ? err.message : String(err) }));
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      const granted = perm === 'granted';
      await updateSettings({
        reminderTime: isValidReminderTime(time) ? time : DEFAULT_REMINDER_TIME,
        reminderEnabled: granted,
        onboardingDone: true,
      });
      navigate('/', { replace: true });
    } finally {
      setFinishing(false);
    }
  };

  const permissionState: PermissionState = perm ?? 'default';
  const reminderTime = isValidReminderTime(time) ? time : DEFAULT_REMINDER_TIME;

  return (
    <div className="onboarding">
      <div className="onboarding__top">
        <Brand asLink={false} />
        <div className="onboarding__lang">
          <Segmented<Language>
            ariaLabel={t('onboarding.language')}
            value={settings.language}
            onChange={onLanguage}
            options={[
              { value: 'ru', label: t('settings.language.ru') },
              { value: 'en', label: t('settings.language.en') },
            ]}
          />
        </div>
      </div>

      <section className="onboarding__panel glass" aria-labelledby="onboarding-title">
        <div className="onboarding__progress">
          <span className="t-caption muted">
            {t('onboarding.step', { current: step + 1, total: TOTAL_STEPS })}
          </span>
          <div className="dots" aria-hidden="true">
            {Array.from({ length: TOTAL_STEPS }, (_, index) => (
              <span key={index} className={`dot${index === step ? ' dot--active' : ''}${index < step ? ' dot--done' : ''}`} />
            ))}
          </div>
        </div>

        {step === 0 ? (
          <div className="onboarding__step">
            <img
              className="onboarding__icon"
              src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
              alt=""
              width={96}
              height={96}
            />
            <p className="t-overline muted">{t('onboarding.welcome.overline')}</p>
            <h1 className="t-h1" id="onboarding-title">
              {t('onboarding.welcome.title')}
            </h1>
            <p className="t-body-lg muted onboarding__lead">{t('onboarding.welcome.text')}</p>
            <ul className="feature-list">
              <li>
                <Smile className="icon" aria-hidden="true" />
                <span>{t('onboarding.welcome.f1')}</span>
              </li>
              <li>
                <CalendarCheck className="icon" aria-hidden="true" />
                <span>{t('onboarding.welcome.f2')}</span>
              </li>
              <li>
                <BellRing className="icon" aria-hidden="true" />
                <span>{t('onboarding.welcome.f3')}</span>
              </li>
            </ul>
            <button type="button" className="btn btn--primary btn--wide" onClick={() => setStep(1)}>
              <Sparkles className="icon icon--sm" aria-hidden="true" />
              {t('onboarding.welcome.start')}
            </button>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="onboarding__step">
            <span className="onboarding__badge">
              <Clock className="icon" aria-hidden="true" />
            </span>
            <p className="t-overline muted">{t('onboarding.reminder.overline')}</p>
            <h1 className="t-h1" id="onboarding-title">
              {t('onboarding.reminder.title')}
            </h1>
            <p className="t-body-lg muted onboarding__lead">{t('onboarding.reminder.text')}</p>

            <div className="field onboarding__time">
              <label className="field__label" htmlFor="onboarding-time">
                {t('onboarding.reminder.timeLabel')}
              </label>
              <input
                id="onboarding-time"
                className="input input--time"
                type="time"
                value={time}
                onChange={(event) => onTime(event.target.value)}
                required
              />
            </div>

            <div className={`notify-card notify-card--${permissionState}`}>
              <div className="notify-card__text">
                <span className="t-label">{t('onboarding.reminder.notifyTitle')}</span>
                <span className="t-caption muted" role="status">
                  {t(PERMISSION_KEYS[permissionState])}
                </span>
              </div>
              {permissionState === 'granted' ? (
                <span className="notify-card__ok" aria-hidden="true">
                  <Check className="icon" />
                </span>
              ) : permissionState === 'default' ? (
                <button type="button" className="btn btn--ghost btn--sm" onClick={() => void onAllow()} disabled={busy}>
                  <BellRing className="icon icon--sm" aria-hidden="true" />
                  {t('onboarding.reminder.allow')}
                </button>
              ) : (
                <CircleAlert className="icon icon--danger" aria-hidden="true" />
              )}
            </div>
            {allowError ? (
              <p className="inline-error" role="alert">
                <CircleAlert className="icon icon--sm" aria-hidden="true" />
                {allowError}
              </p>
            ) : null}

            <div className="onboarding__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setStep(0)}>
                {t('common.back')}
              </button>
              <button type="button" className="btn btn--primary grow" onClick={() => setStep(2)} disabled={busy}>
                {t('onboarding.reminder.continue')}
              </button>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="onboarding__step">
            <span className="onboarding__badge onboarding__badge--ok">
              <Target className="icon" aria-hidden="true" />
            </span>
            <p className="t-overline muted">{t('onboarding.ready.overline')}</p>
            <h1 className="t-h1" id="onboarding-title">
              {t('onboarding.ready.title')}
            </h1>
            {permissionState === 'granted' ? (
              <p className="t-body-lg muted onboarding__lead">
                {t('onboarding.ready.summary', { time: reminderTime })}
              </p>
            ) : (
              <p className="t-body-lg muted onboarding__lead">{t('onboarding.ready.remindersOff')}</p>
            )}

            <div className="onboarding__actions">
              <button type="button" className="btn btn--ghost" onClick={() => setStep(1)}>
                {t('common.back')}
              </button>
              <button type="button" className="btn btn--primary grow" onClick={() => void finish()} disabled={finishing}>
                <Smile className="icon icon--sm" aria-hidden="true" />
                {t('onboarding.ready.cta')}
              </button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
