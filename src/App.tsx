import { useEffect, useState } from 'react';
import { App as CapacitorApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { useLiveQuery } from 'dexie-react-hooks';
import { Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { Layout } from './app/Layout';
import { SettingsProvider, useSettings } from './app/SettingsContext';
import { ToastProvider } from './app/ToastContext';
import { useI18n } from './i18n/useI18n';
import { db } from './lib/db';
import { applyRuntime } from './lib/runtime';
import { initSync } from './lib/sync';
import { HistoryPage } from './pages/History';
import { NotFoundPage } from './pages/NotFound';
import { OnboardingPage } from './pages/Onboarding';
import { SettingsPage } from './pages/Settings';
import { StatsPage } from './pages/Stats';
import { TodayPage } from './pages/Today';

function Splash({ label }: { label: string }) {
  return (
    <div className="splash" aria-busy="true">
      <img
        className="splash__icon"
        src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
        alt=""
        width={72}
        height={72}
      />
      <p className="wordmark splash__wordmark">Step11kk Mood</p>
      <div className="skeleton skeleton--line splash__bar" />
      <span className="sr-only">{label}</span>
    </div>
  );
}

function AppRoutes() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const { settings, ready } = useSettings();
  const entries = useLiveQuery(() => db.entries.toArray(), []);
  const [tick, setTick] = useState(0);

  // Синхронизация запускается один раз при старте.
  useEffect(() => {
    initSync();
  }, []);

  // Android: переход по step11kk-mood://rate из уведомления или виджета открывает «Сегодня».
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    let disposed = false;
    let removeListener: (() => void) | null = null;
    const goToday = () => navigate('/');
    void CapacitorApp.addListener('appUrlOpen', (event) => {
      if (event.url?.startsWith('step11kk-mood://rate')) goToday();
    }).then((handle) => {
      if (disposed) void handle.remove();
      else removeListener = () => void handle.remove();
    });
    void CapacitorApp.getLaunchUrl()
      .then((result) => {
        if (result?.url?.startsWith('step11kk-mood://rate')) goToday();
      })
      .catch(() => undefined);
    return () => {
      disposed = true;
      removeListener?.();
    };
  }, [navigate]);

  // Периодически и при возврате на вкладку пересчитываем напоминания и «сегодня».
  useEffect(() => {
    const bump = () => setTick((value) => value + 1);
    const interval = setInterval(bump, 60_000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') bump();
    };
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', bump);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', bump);
    };
  }, []);

  // Единый мост: тема/язык/плотность, снимок для Android-виджета, напоминания, синхронизация.
  useEffect(() => {
    if (settings && entries) applyRuntime(settings, entries);
    // tick намеренно в зависимостях: раз в минуту проверяем смену дня и время напоминания.
  }, [settings, entries, tick]);

  if (!ready || !settings || entries === undefined) {
    return <Splash label={t('common.loading')} />;
  }

  return (
    <Routes>
      <Route
        path="/onboarding"
        element={settings.onboardingDone ? <Navigate to="/" replace /> : <OnboardingPage />}
      />
      <Route element={settings.onboardingDone ? <Layout /> : <Navigate to="/onboarding" replace />}>
        <Route index element={<TodayPage />} />
        <Route path="history" element={<HistoryPage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export function App() {
  return (
    <SettingsProvider>
      <ToastProvider>
        <AppRoutes />
      </ToastProvider>
    </SettingsProvider>
  );
}
