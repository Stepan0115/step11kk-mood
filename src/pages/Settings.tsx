import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BellRing,
  CheckCircle2,
  CircleAlert,
  Cloud,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Globe,
  Info,
  LogIn,
  LogOut,
  Monitor,
  Moon,
  Palette,
  RefreshCw,
  Send,
  Smartphone,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppSettings, useSettings } from '../app/SettingsContext';
import { useToast } from '../app/ToastContext';
import { Modal } from '../components/Modal';
import { Segmented } from '../components/Segmented';
import { Switch } from '../components/Switch';
import { useI18n } from '../i18n/useI18n';
import { formatDateTime, type TranslationKey } from '../i18n';
import {
  buildCSV,
  buildJSONBackup,
  buildMarkdownReport,
  parseImportFile,
  planImport,
  type ParsedBackup,
} from '../lib/backup';
import { isBackendConfigured } from '../lib/backend';
import { applyImportPlan, db, tombstoneAllEntries } from '../lib/db';
import { addDaysISO } from '../lib/dates';
import { fileDate, saveTextFile } from '../lib/files';
import { Capacitor } from '@capacitor/core';
import { getNotificationPermission, requestNotificationPermission, showTestNotification, type PermissionState } from '../lib/notify';
import { disablePush, enablePush, hasActivePushSubscription, pushEnvironment } from '../lib/push';
import { getActiveEntries } from '../lib/stats';
import {
  ANDROID_APK_FILENAME,
  ANDROID_APK_URL,
  APP_VERSION,
  AUTHOR_HANDLE,
  AUTHOR_URL,
  isValidReminderTime,
  SITE_URL,
} from '../lib/settings';
import { signInWithEmail, signOutUser, signUpWithEmail, syncNow, useSyncState } from '../lib/sync';
import type { Density, ImportMode, Language, Settings, ThemeMode } from '../lib/types';

function errText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

const AUTH_ERROR_KEYS: Record<string, TranslationKey> = {
  bad_credentials: 'settings.account.badCredentials',
  email_taken: 'settings.account.emailTaken',
  password_short: 'settings.account.passwordShort',
  invalid_email: 'settings.account.invalidEmail',
  offline: 'settings.account.offline',
  not_configured: 'settings.account.notConfigured',
};

const PERMISSION_TEXT: Record<PermissionState, TranslationKey> = {
  granted: 'settings.reminders.permission.granted',
  denied: 'settings.reminders.permission.denied',
  default: 'settings.reminders.permission.default',
  unsupported: 'settings.reminders.permission.denied',
};

interface ImportState {
  name: string;
  parsed: ParsedBackup;
}

export function SettingsPage() {
  const { t, lang } = useI18n();
  const settings = useAppSettings();
  const { updateSettings } = useSettings();
  const { toast } = useToast();
  const entries = useLiveQuery(() => db.entries.toArray(), [], []);
  const sync = useSyncState();
  const online = typeof navigator === 'undefined' ? true : navigator.onLine;

  const activeEntries = useMemo(() => getActiveEntries(entries ?? []), [entries]);

  const update = useCallback(
    async (patch: Partial<Settings>) => {
      try {
        await updateSettings(patch);
      } catch {
        toast(t('errors.generic'), 'danger');
      }
    },
    [updateSettings, toast, t],
  );

  // ---------- Уведомления ----------
  const [perm, setPerm] = useState<PermissionState | null>(null);
  const [permBusy, setPermBusy] = useState(false);
  const [permError, setPermError] = useState<string | null>(null);
  const [testBusy, setTestBusy] = useState(false);
  const [testError, setTestError] = useState<string | null>(null);

  const refreshPerm = useCallback(async () => {
    setPerm(await getNotificationPermission());
  }, []);

  useEffect(() => {
    void refreshPerm();
    const onVisible = () => {
      if (document.visibilityState === 'visible') void refreshPerm();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [refreshPerm]);

  const onRequestPermission = async () => {
    setPermBusy(true);
    setPermError(null);
    try {
      setPerm(await requestNotificationPermission());
    } catch (err) {
      setPermError(t('settings.reminders.permission.error', { error: errText(err) }));
    } finally {
      setPermBusy(false);
    }
  };

  const onTestNotification = async () => {
    setTestBusy(true);
    setTestError(null);
    try {
      let state = await getNotificationPermission();
      if (state === 'default') state = await requestNotificationPermission();
      setPerm(state);
      if (state !== 'granted') {
        setTestError(t(PERMISSION_TEXT[state]));
        return;
      }
      await showTestNotification(lang);
      toast(t('settings.reminders.testSent'));
    } catch (err) {
      setTestError(t('settings.reminders.testError', { error: errText(err) }));
    } finally {
      setTestBusy(false);
    }
  };

  const onTimeChange = (value: string) => {
    if (isValidReminderTime(value)) void update({ reminderTime: value });
  };

  // ---------- Web Push ----------
  const pushEnv = pushEnvironment();
  const [pushOn, setPushOn] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [pushError, setPushError] = useState<string | null>(null);
  const userId = sync.user?.id ?? null;

  useEffect(() => {
    let cancelled = false;
    void hasActivePushSubscription().then((active) => {
      if (!cancelled) setPushOn(active);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const describePushError = useCallback(
    (code: string) => {
      if (code === 'denied') return t('settings.reminders.push.denied');
      if (code === 'need_login') return t('settings.reminders.push.needLogin');
      if (code === 'no-config') return t('settings.reminders.push.needConfig');
      if (code === 'unsupported') return t('settings.reminders.push.unsupported');
      return t('settings.reminders.push.error', { error: code });
    },
    [t],
  );

  const onTogglePush = async () => {
    setPushBusy(true);
    setPushError(null);
    try {
      const result = pushOn ? await disablePush() : await enablePush();
      if (result.ok) {
        setPushOn(!pushOn);
      } else {
        setPushError(describePushError(result.error));
      }
    } finally {
      setPushBusy(false);
    }
  };

  // ---------- Аккаунт ----------
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [signOutOpen, setSignOutOpen] = useState(false);

  const describeAuthError = useCallback(
    (code: string) => {
      const key = AUTH_ERROR_KEYS[code];
      return key ? t(key) : t('settings.account.authError', { error: code });
    },
    [t],
  );

  const onAuth = async (kind: 'in' | 'up') => {
    setAuthError(null);
    const cleanEmail = email.trim();
    if (!/^\S+@\S+\.\S+$/.test(cleanEmail)) {
      setAuthError(t('settings.account.invalidEmail'));
      return;
    }
    if (password.length < 6) {
      setAuthError(t('settings.account.passwordShort'));
      return;
    }
    if (kind === 'in') {
      const result = await signInWithEmail(cleanEmail, password);
      if (!result.ok) {
        setAuthError(describeAuthError(result.error));
        return;
      }
      setPassword('');
      toast(t('settings.account.signInDone'));
      return;
    }
    const result = await signUpWithEmail(cleanEmail, password);
    if (!result.ok) {
      setAuthError(describeAuthError(result.error));
      return;
    }
    setPassword('');
    toast(t(result.needsConfirmation ? 'settings.account.confirmEmail' : 'settings.account.signUpDone'));
  };

  const onSignOut = async () => {
    await signOutUser();
    setSignOutOpen(false);
    setPushOn(false);
  };

  // ---------- Экспорт ----------
  const [exportBusy, setExportBusy] = useState<string | null>(null);

  const onExport = async (kind: 'json' | 'csv' | 'md') => {
    setExportBusy(kind);
    try {
      const today = fileDate();
      if (kind === 'json') {
        await saveTextFile(
          `step11kk-mood-backup-${today}.json`,
          buildJSONBackup(entries ?? [], settings),
          'application/json',
        );
      } else if (kind === 'csv') {
        await saveTextFile(
          `step11kk-mood-${today}.csv`,
          buildCSV(entries ?? []),
          'text/csv;charset=utf-8',
        );
      } else {
        const todayISO = today;
        const range = activeEntries.length
          ? { from: activeEntries[0].date, to: todayISO }
          : { from: addDaysISO(todayISO, -29), to: todayISO };
        await saveTextFile(
          `step11kk-mood-report-${today}.md`,
          buildMarkdownReport(entries ?? [], range, lang),
          'text/markdown;charset=utf-8',
        );
      }
    } catch (err) {
      toast(t('settings.data.exportError', { error: errText(err) }), 'danger');
    } finally {
      setExportBusy(null);
    }
  };

  // ---------- Импорт ----------
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importState, setImportState] = useState<ImportState | null>(null);
  const [importMode, setImportMode] = useState<ImportMode>('merge');
  const [importBusy, setImportBusy] = useState(false);
  const [readingFile, setReadingFile] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const importPlan = useMemo(
    () => (importState ? planImport(entries ?? [], importState.parsed.entries, importMode) : null),
    [importState, entries, importMode],
  );

  const onPickFile = () => {
    setImportError(null);
    fileInputRef.current?.click();
  };

  const onFileChange = async (file: File | null) => {
    if (!file) return;
    setReadingFile(true);
    setImportError(null);
    try {
      const text = await file.text();
      const parsed = parseImportFile(text, file.name);
      if (parsed.entries.length === 0) {
        const messages = [...new Set(parsed.problems.map((problem) => t(`errors.${problem.code}`)))];
        setImportError(messages.length ? messages.join(' ') : t('errors.no_entries'));
        return;
      }
      setImportMode('merge');
      setImportState({ name: file.name, parsed });
    } catch (err) {
      setImportError(t('settings.data.importReadError', { error: errText(err) }));
    } finally {
      setReadingFile(false);
    }
  };

  const onConfirmImport = async () => {
    if (!importState || !importPlan || importBusy) return;
    setImportBusy(true);
    try {
      if (importMode === 'replace') {
        // Автоматическая резервная копия перед заменой всех данных.
        await saveTextFile(
          `step11kk-mood-before-import-${fileDate()}.json`,
          buildJSONBackup(entries ?? [], settings),
          'application/json',
        );
      }
      await applyImportPlan(importPlan);
      const backupSettings = importState.parsed.settings;
      if (backupSettings && Object.keys(backupSettings).length > 0) {
        await updateSettings(backupSettings);
      }
      if (importMode === 'merge') {
        toast(
          t('settings.data.importDoneMerge', {
            added: importPlan.added.length,
            updated: importPlan.updated.length,
          }),
        );
      } else {
        toast(
          t('settings.data.importDoneReplace', {
            added: importPlan.added.length,
            updated: importPlan.updated.length,
            removed: importPlan.removed.length,
          }),
        );
        toast(t('settings.data.importAutoBackup'));
      }
      setImportState(null);
    } catch (err) {
      toast(t('settings.data.importReadError', { error: errText(err) }), 'danger');
    } finally {
      setImportBusy(false);
    }
  };

  // ---------- Сброс ----------
  const [resetOpen, setResetOpen] = useState(false);
  const [resetBusy, setResetBusy] = useState(false);

  const onReset = async () => {
    if (resetBusy) return;
    setResetBusy(true);
    try {
      await tombstoneAllEntries();
      setResetOpen(false);
      toast(t('settings.data.resetDone'));
    } catch {
      toast(t('errors.generic'), 'danger');
    } finally {
      setResetBusy(false);
    }
  };

  const syncStatusText = (() => {
    if (sync.status === 'syncing') return t('settings.account.syncing');
    if (sync.status === 'offline') return t('settings.account.offline');
    if (sync.status === 'error') {
      return t('settings.account.syncError', { error: sync.error ?? t('errors.generic') });
    }
    if (sync.lastSyncedAt) return t('settings.account.syncedAt', { time: formatDateTime(sync.lastSyncedAt, lang) });
    return t('settings.account.notSynced');
  })();

  return (
    <div className="page">
      <header className="page-head">
        <p className="t-overline muted">{t('settings.overline')}</p>
        <h1 className="t-h1">{t('settings.title')}</h1>
        <p className="t-body muted page-head__text">{t('settings.text')}</p>
      </header>

      <div className="settings-stack">
        {/* ============ Оформление ============ */}
        <section className="panel settings-section" aria-labelledby="set-appearance">
          <div className="settings-section__head">
            <span className="settings-section__icon">
              <Palette className="icon" aria-hidden="true" />
            </span>
            <div>
              <h2 className="t-h3" id="set-appearance">
                {t('settings.appearance.title')}
              </h2>
            </div>
          </div>

          <div className="setting-row">
            <span className="t-label">{t('settings.appearance.theme')}</span>
            <Segmented<ThemeMode>
              ariaLabel={t('settings.appearance.theme')}
              value={settings.theme}
              onChange={(theme) => void update({ theme })}
              options={[
                { value: 'system', label: t('settings.theme.system'), icon: <Monitor className="icon icon--sm" aria-hidden="true" /> },
                { value: 'light', label: t('settings.theme.light'), icon: <Sun className="icon icon--sm" aria-hidden="true" /> },
                { value: 'dark', label: t('settings.theme.dark'), icon: <Moon className="icon icon--sm" aria-hidden="true" /> },
              ]}
            />
          </div>

          <div className="setting-row">
            <span className="t-label">{t('settings.appearance.density')}</span>
            <Segmented<Density>
              ariaLabel={t('settings.appearance.density')}
              value={settings.density}
              onChange={(density) => void update({ density })}
              options={[
                { value: 'comfy', label: t('settings.density.comfy') },
                { value: 'compact', label: t('settings.density.compact') },
              ]}
            />
          </div>

          <div className="setting-row">
            <span className="t-label">{t('settings.appearance.language')}</span>
            <Segmented<Language>
              ariaLabel={t('settings.appearance.language')}
              value={settings.language}
              onChange={(language) => void update({ language })}
              options={[
                { value: 'ru', label: t('settings.language.ru') },
                { value: 'en', label: t('settings.language.en') },
              ]}
            />
          </div>
        </section>

        {/* ============ Напоминания ============ */}
        <section className="panel settings-section" aria-labelledby="set-reminders">
          <div className="settings-section__head">
            <span className="settings-section__icon">
              <BellRing className="icon" aria-hidden="true" />
            </span>
            <div>
              <h2 className="t-h3" id="set-reminders">
                {t('settings.reminders.title')}
              </h2>
              <p className="t-caption muted">{t('settings.reminders.hint')}</p>
            </div>
          </div>

          <Switch
            label={t('settings.reminders.enable')}
            checked={settings.reminderEnabled}
            onChange={(reminderEnabled) => void update({ reminderEnabled })}
          />

          <div className="field">
            <label className="field__label" htmlFor="reminder-time">
              {t('settings.reminders.time')}
            </label>
            <input
              id="reminder-time"
              className="input input--time"
              type="time"
              value={settings.reminderTime}
              onChange={(event) => onTimeChange(event.target.value)}
              disabled={!settings.reminderEnabled}
              required
            />
          </div>

          <div className={`notify-card notify-card--${perm ?? 'default'}`}>
            <div className="notify-card__text">
              <span className="t-label">{t('onboarding.reminder.notifyTitle')}</span>
              <span className="t-caption muted" role="status">
                {t(PERMISSION_TEXT[perm ?? 'default'])}
              </span>
            </div>
            {perm === 'granted' ? (
              <CheckCircle2 className="icon notify-card__ok" aria-hidden="true" />
            ) : perm === 'default' ? (
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => void onRequestPermission()}
                disabled={permBusy}
              >
                {t('settings.reminders.permission.request')}
              </button>
            ) : (
              <CircleAlert className="icon icon--danger" aria-hidden="true" />
            )}
          </div>
          {permError ? (
            <p className="inline-error" role="alert">
              <CircleAlert className="icon icon--sm" aria-hidden="true" />
              {permError}
            </p>
          ) : null}

          <div className="row">
            <button type="button" className="btn btn--ghost" onClick={() => void onTestNotification()} disabled={testBusy}>
              <Send className="icon icon--sm" aria-hidden="true" />
              {t('settings.reminders.test')}
            </button>
          </div>
          {testError ? (
            <p className="inline-error" role="alert">
              <CircleAlert className="icon icon--sm" aria-hidden="true" />
              {testError}
            </p>
          ) : null}
          {Capacitor.isNativePlatform() ? (
            <p className="t-caption muted">{t('settings.reminders.snoozeHint')}</p>
          ) : null}
        </section>

        {/* ============ Push ============ */}
        <section className="panel settings-section" aria-labelledby="set-push">
          <div className="settings-section__head">
            <span className="settings-section__icon">
              <Smartphone className="icon" aria-hidden="true" />
            </span>
            <div>
              <h2 className="t-h3" id="set-push">
                {t('settings.reminders.push.title')}
              </h2>
              <p className="t-caption muted">{t('settings.reminders.push.text')}</p>
            </div>
          </div>

          {pushEnv === 'no-config' ? (
            <p className="t-body muted">{t('settings.reminders.push.needConfig')}</p>
          ) : pushEnv === 'unsupported' ? (
            <p className="t-body muted">{t('settings.reminders.push.unsupported')}</p>
          ) : (
            <>
              <div className="row">
                <span className={`badge${pushOn ? ' badge--ok' : ''}`}>
                  {pushOn ? <CheckCircle2 className="icon icon--sm" aria-hidden="true" /> : <BellRing className="icon icon--sm" aria-hidden="true" />}
                  {pushOn ? t('settings.reminders.push.on') : t('settings.reminders.push.off')}
                </span>
              </div>
              {!sync.user ? (
                <p className="t-caption muted">{t('settings.reminders.push.needLogin')}</p>
              ) : !pushOn ? (
                <p className="t-caption muted">{t('settings.reminders.push.localOnly')}</p>
              ) : null}
              <div className="row">
                <button
                  type="button"
                  className={`btn ${pushOn ? 'btn--ghost' : 'btn--primary'}`}
                  onClick={() => void onTogglePush()}
                  disabled={pushBusy || !sync.user || !sync.configured}
                >
                  <BellRing className="icon icon--sm" aria-hidden="true" />
                  {pushOn ? t('settings.reminders.push.disable') : t('settings.reminders.push.enable')}
                </button>
              </div>
              {pushError ? (
                <p className="inline-error" role="alert">
                  <CircleAlert className="icon icon--sm" aria-hidden="true" />
                  {pushError}
                </p>
              ) : null}
            </>
          )}
        </section>

        {/* ============ Аккаунт ============ */}
        <section className="panel settings-section" aria-labelledby="set-account">
          <div className="settings-section__head">
            <span className="settings-section__icon">
              <Cloud className="icon" aria-hidden="true" />
            </span>
            <div>
              <h2 className="t-h3" id="set-account">
                {t('settings.account.title')}
              </h2>
              <p className="t-caption muted">{t('settings.account.text')}</p>
            </div>
          </div>

          {!isBackendConfigured || !sync.configured ? (
            <p className="t-body muted">{t('settings.account.notConfigured')}</p>
          ) : sync.user ? (
            <>
              <div className="account-card">
                <div>
                  <p className="t-overline muted">{t('settings.account.signedInAs', { email: sync.user.email })}</p>
                  <p className="t-caption muted" role="status">
                    {syncStatusText}
                  </p>
                </div>
                <div className="row">
                  <button
                    type="button"
                    className="btn btn--primary"
                    onClick={() => void syncNow()}
                    disabled={sync.status === 'syncing' || !online}
                  >
                    <RefreshCw className={`icon icon--sm${sync.status === 'syncing' ? ' spin' : ''}`} aria-hidden="true" />
                    {sync.status === 'syncing' ? t('settings.account.syncing') : t('settings.account.syncNow')}
                  </button>
                  <button type="button" className="btn btn--ghost" onClick={() => setSignOutOpen(true)} disabled={sync.authBusy}>
                    <LogOut className="icon icon--sm" aria-hidden="true" />
                    {t('settings.account.signOut')}
                  </button>
                </div>
              </div>
              {sync.status === 'error' && sync.error ? (
                <p className="inline-error" role="alert">
                  <CircleAlert className="icon icon--sm" aria-hidden="true" />
                  {t('settings.account.syncError', { error: sync.error })}
                </p>
              ) : null}
              {sync.status === 'offline' ? <p className="t-caption muted">{t('settings.account.offline')}</p> : null}
            </>
          ) : (
            <form
              className="account-form"
              onSubmit={(event) => {
                event.preventDefault();
                void onAuth('in');
              }}
              noValidate
            >
              <div className="account-form__grid">
                <div className="field">
                  <label className="field__label" htmlFor="account-email">
                    {t('settings.account.email')}
                  </label>
                  <input
                    id="account-email"
                    className="input"
                    type="email"
                    autoComplete="email"
                    inputMode="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="name@example.com"
                  />
                </div>
                <div className="field">
                  <label className="field__label" htmlFor="account-password">
                    {t('settings.account.password')}
                  </label>
                  <input
                    id="account-password"
                    className="input"
                    type="password"
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    minLength={6}
                  />
                </div>
              </div>
              {authError ? (
                <p className="inline-error" role="alert">
                  <CircleAlert className="icon icon--sm" aria-hidden="true" />
                  {authError}
                </p>
              ) : null}
              <div className="row">
                <button type="submit" className="btn btn--primary" disabled={sync.authBusy}>
                  <LogIn className="icon icon--sm" aria-hidden="true" />
                  {t('settings.account.signIn')}
                </button>
                <button
                  type="button"
                  className="btn btn--ghost"
                  onClick={() => void onAuth('up')}
                  disabled={sync.authBusy}
                >
                  {t('settings.account.signUp')}
                </button>
              </div>
              <p className="t-caption muted">{t('settings.account.mergeNote')}</p>
            </form>
          )}
        </section>

        {/* ============ Данные ============ */}
        <section className="panel settings-section" aria-labelledby="set-data">
          <div className="settings-section__head">
            <span className="settings-section__icon">
              <Database className="icon" aria-hidden="true" />
            </span>
            <div>
              <h2 className="t-h3" id="set-data">
                {t('settings.data.title')}
              </h2>
              <p className="t-caption muted">{t('settings.data.text')}</p>
            </div>
          </div>

          <p className="t-caption muted">{t('settings.data.entriesCount', { count: activeEntries.length })}</p>

          <div className="data-list">
            <div className="data-row">
              <span className="data-row__icon">
                <FileJson className="icon" aria-hidden="true" />
              </span>
              <div className="data-row__text">
                <span className="t-label">{t('settings.data.exportJson')}</span>
                <span className="t-caption muted">{t('settings.data.exportJsonText')}</span>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => void onExport('json')}
                disabled={exportBusy !== null}
              >
                <Download className="icon icon--sm" aria-hidden="true" />
                {t('common.download')}
              </button>
            </div>

            <div className="data-row">
              <span className="data-row__icon">
                <FileSpreadsheet className="icon" aria-hidden="true" />
              </span>
              <div className="data-row__text">
                <span className="t-label">{t('settings.data.exportCsv')}</span>
                <span className="t-caption muted">{t('settings.data.exportCsvText')}</span>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => void onExport('csv')}
                disabled={exportBusy !== null}
              >
                <Download className="icon icon--sm" aria-hidden="true" />
                {t('common.download')}
              </button>
            </div>

            <div className="data-row">
              <span className="data-row__icon">
                <FileText className="icon" aria-hidden="true" />
              </span>
              <div className="data-row__text">
                <span className="t-label">{t('settings.data.exportMd')}</span>
                <span className="t-caption muted">{t('settings.data.exportMdText')}</span>
              </div>
              <button
                type="button"
                className="btn btn--ghost btn--sm"
                onClick={() => void onExport('md')}
                disabled={exportBusy !== null}
              >
                <Download className="icon icon--sm" aria-hidden="true" />
                {t('common.download')}
              </button>
            </div>
          </div>

          <div className="data-import">
            <div className="data-row data-row--plain">
              <span className="data-row__icon">
                <Upload className="icon" aria-hidden="true" />
              </span>
              <div className="data-row__text">
                <span className="t-label">{t('settings.data.import')}</span>
                <span className="t-caption muted">{t('settings.data.importText')}</span>
              </div>
              <button type="button" className="btn btn--ghost btn--sm" onClick={onPickFile} disabled={readingFile}>
                <Upload className="icon icon--sm" aria-hidden="true" />
                {readingFile ? t('settings.data.importing') : t('settings.data.importButton')}
              </button>
              <input
                ref={fileInputRef}
                className="sr-only"
                type="file"
                accept=".json,.csv,application/json,text/csv,text/plain"
                tabIndex={-1}
                aria-hidden="true"
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  event.target.value = '';
                  void onFileChange(file);
                }}
              />
            </div>
            {importError ? (
              <p className="inline-error" role="alert">
                <CircleAlert className="icon icon--sm" aria-hidden="true" />
                {importError}
              </p>
            ) : null}
          </div>

          <hr className="divider" />

          <div className="data-danger">
            <div className="data-row__text">
              <span className="t-label">{t('settings.data.reset')}</span>
              <span className="t-caption muted">{t('settings.account.mergeNote')}</span>
            </div>
            <button type="button" className="btn btn--danger" onClick={() => setResetOpen(true)} disabled={(entries ?? []).filter((e) => !e.deleted).length === 0}>
              <Trash2 className="icon icon--sm" aria-hidden="true" />
              {t('settings.data.reset')}
            </button>
          </div>
        </section>

        {/* ============ О приложении ============ */}
        <section className="panel settings-section" aria-labelledby="set-about">
          <div className="settings-section__head">
            <span className="settings-section__icon">
              <Info className="icon" aria-hidden="true" />
            </span>
            <div>
              <h2 className="t-h3" id="set-about">
                {t('settings.about.title')}
              </h2>
              <p className="t-caption muted">{t('settings.about.text')}</p>
            </div>
          </div>
          <div className="row">
            <span className="badge">{t('settings.about.version', { version: APP_VERSION })}</span>
            <span className="badge">
              {isBackendConfigured ? (
                <Cloud className="icon icon--sm" aria-hidden="true" />
              ) : (
                <Smartphone className="icon icon--sm" aria-hidden="true" />
              )}
              {isBackendConfigured ? t('settings.about.cloud') : t('settings.about.local')}
            </span>
          </div>
          <p className="t-caption muted">{t('settings.about.author', { handle: AUTHOR_HANDLE })}</p>
          <div className="row">
            <a
              className="btn btn--ghost"
              href={AUTHOR_URL}
              target="_blank"
              rel="noreferrer"
              aria-label={t('settings.about.telegramAria', { handle: AUTHOR_HANDLE })}
            >
              <Send className="icon icon--sm" aria-hidden="true" />
              {t('settings.about.telegram', { handle: AUTHOR_HANDLE })}
            </a>
            {Capacitor.isNativePlatform() ? (
              <a
                className="btn btn--ghost"
                href={SITE_URL}
                target="_blank"
                rel="noreferrer"
                aria-label={t('settings.about.siteAria')}
              >
                <Globe className="icon icon--sm" aria-hidden="true" />
                {t('settings.about.site')}
              </a>
            ) : (
              <a
                className="btn btn--ghost"
                href={ANDROID_APK_URL}
                download={ANDROID_APK_FILENAME}
                aria-label={t('settings.about.apkAria')}
              >
                <Download className="icon icon--sm" aria-hidden="true" />
                {t('settings.about.apk')}
              </a>
            )}
          </div>
          <p className="t-caption muted">{t('settings.about.apkHint')}</p>
        </section>
      </div>

      {/* ---------- Модалка: выход из аккаунта ---------- */}
      <Modal
        open={signOutOpen}
        onClose={() => setSignOutOpen(false)}
        title={t('settings.account.signOutConfirmTitle')}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setSignOutOpen(false)}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn--primary" onClick={() => void onSignOut()}>
              {t('settings.account.signOut')}
            </button>
          </>
        }
      >
        <p className="t-body">{t('settings.account.signOutConfirmText')}</p>
      </Modal>

      {/* ---------- Модалка: сброс ---------- */}
      <Modal
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        busy={resetBusy}
        title={t('settings.data.resetConfirmTitle')}
        footer={
          <>
            <button type="button" className="btn btn--ghost" onClick={() => setResetOpen(false)} disabled={resetBusy}>
              {t('common.cancel')}
            </button>
            <button type="button" className="btn btn--danger" onClick={() => void onReset()} disabled={resetBusy}>
              {t('settings.data.reset')}
            </button>
          </>
        }
      >
        <p className="t-body">
          {t('settings.data.resetConfirmText', { count: activeEntries.length })}
        </p>
      </Modal>

      {/* ---------- Модалка: предпросмотр импорта ---------- */}
      <Modal
        open={Boolean(importState)}
        onClose={() => {
          if (!importBusy) setImportState(null);
        }}
        busy={importBusy}
        title={t('settings.data.importPreviewTitle')}
        footer={
          <>
            <button
              type="button"
              className="btn btn--ghost"
              onClick={() => setImportState(null)}
              disabled={importBusy}
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              className={`btn ${importMode === 'replace' ? 'btn--danger' : 'btn--primary'}`}
              onClick={() => void onConfirmImport()}
              disabled={importBusy || !importPlan || (importPlan.toPut.length === 0 && importPlan.toTombstone.length === 0)}
            >
              {importMode === 'replace' ? t('settings.data.importReplace') : t('settings.data.importMerge')}
            </button>
          </>
        }
      >
        {importState && importPlan ? (
          <div className="import-preview">
            <p className="t-caption muted">{t('settings.data.importFile', { name: importState.name })}</p>

            <div className="import-modes" role="radiogroup" aria-label={t('settings.data.importPreviewTitle')}>
              <button
                type="button"
                role="radio"
                aria-checked={importMode === 'merge'}
                className={`import-mode${importMode === 'merge' ? ' import-mode--active' : ''}`}
                onClick={() => setImportMode('merge')}
                disabled={importBusy}
              >
                <span className="t-label">{t('settings.data.importMerge')}</span>
                <span className="t-caption muted">{t('settings.data.importMergeHint')}</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={importMode === 'replace'}
                className={`import-mode${importMode === 'replace' ? ' import-mode--active' : ''}`}
                onClick={() => setImportMode('replace')}
                disabled={importBusy}
              >
                <span className="t-label">{t('settings.data.importReplace')}</span>
                <span className="t-caption muted">{t('settings.data.importReplaceHint')}</span>
              </button>
            </div>

            <ul className="import-stats">
              <li>
                <span>{t('settings.data.importAdded', { count: importPlan.added.length })}</span>
                <span className="mono-num">{importPlan.added.length}</span>
              </li>
              <li>
                <span>{t('settings.data.importUpdated', { count: importPlan.updated.length })}</span>
                <span className="mono-num">{importPlan.updated.length}</span>
              </li>
              <li>
                <span>{t('settings.data.importUnchanged', { count: importPlan.unchanged.length })}</span>
                <span className="mono-num">{importPlan.unchanged.length}</span>
              </li>
              {importMode === 'replace' ? (
                <li>
                  <span>{t('settings.data.importRemoved', { count: importPlan.removed.length })}</span>
                  <span className="mono-num">{importPlan.removed.length}</span>
                </li>
              ) : null}
            </ul>

            {importState.parsed.problems.length > 0 ? (
              <div className="import-problems">
                <p className="t-caption import-problems__title">
                  <CircleAlert className="icon icon--sm" aria-hidden="true" />
                  {t('settings.data.importProblems', { count: importState.parsed.problems.length })}
                </p>
                <ul>
                  {importState.parsed.problems.slice(0, 8).map((problem, index) => (
                    <li key={`${problem.row}-${problem.code}-${index}`} className="t-caption">
                      {problem.row > 0
                        ? t('settings.data.importProblemRow', {
                            row: problem.row,
                            message: t(`errors.${problem.code}`),
                          })
                        : t(`errors.${problem.code}`)}
                    </li>
                  ))}
                  {importState.parsed.problems.length > 8 ? (
                    <li className="t-caption muted">… +{importState.parsed.problems.length - 8}</li>
                  ) : null}
                </ul>
              </div>
            ) : null}

            {importState.parsed.settings ? (
              <p className="t-caption muted">{t('settings.data.importSettingsNote')}</p>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
