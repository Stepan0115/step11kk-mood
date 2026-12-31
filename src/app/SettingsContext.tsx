import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { loadSettings, saveSettings } from '../lib/db';
import type { Settings } from '../lib/types';

interface SettingsContextValue {
  settings: Settings | null;
  ready: boolean;
  updateSettings: (patch: Partial<Settings>) => Promise<Settings>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const settings = useLiveQuery(() => loadSettings(), [], undefined);
  const updateSettings = useCallback((patch: Partial<Settings>) => saveSettings(patch), []);
  const value = useMemo<SettingsContextValue>(
    () => ({
      settings: settings ?? null,
      ready: settings !== undefined,
      updateSettings,
    }),
    [settings, updateSettings],
  );
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}

/** Настройки, когда они уже загружены (внутри защищённой части приложения). */
export function useAppSettings(): Settings {
  const { settings } = useSettings();
  if (!settings) throw new Error('Settings are not loaded yet');
  return settings;
}
