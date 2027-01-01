import { NavLink, Outlet } from 'react-router-dom';
import { Capacitor } from '@capacitor/core';
import { CalendarDays, ChartColumn, CloudOff, Download, Globe, House, Send, SlidersHorizontal } from 'lucide-react';
import { useI18n } from '../i18n/useI18n';
import { Brand } from '../components/Brand';
import { useOnline } from './useToday';
import {
  ANDROID_APK_FILENAME,
  ANDROID_APK_URL,
  AUTHOR_HANDLE,
  AUTHOR_URL,
  SITE_URL,
} from '../lib/settings';

const NAV_ITEMS = [
  { to: '/', key: 'nav.today', Icon: House, end: true },
  { to: '/history', key: 'nav.history', Icon: CalendarDays, end: false },
  { to: '/stats', key: 'nav.stats', Icon: ChartColumn, end: false },
  { to: '/settings', key: 'nav.settings', Icon: SlidersHorizontal, end: false },
] as const;

export function Layout() {
  const { t } = useI18n();
  const online = useOnline();
  const native = Capacitor.isNativePlatform();

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="sidebar__brand">
          <Brand compact />
        </div>
        <nav className="sidebar__nav" aria-label={t('nav.primary')}>
          {NAV_ITEMS.map(({ to, key, Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav-link${isActive ? ' nav-link--active' : ''}`}
            >
              <Icon className="icon" aria-hidden="true" strokeWidth={1.5} />
              <span>{t(key)}</span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar__foot">
          <a
            className="sidebar__link"
            href={AUTHOR_URL}
            target="_blank"
            rel="noreferrer"
            aria-label={t('settings.about.telegramAria', { handle: AUTHOR_HANDLE })}
          >
            <Send className="icon icon--sm" aria-hidden="true" />
            <span>{AUTHOR_HANDLE}</span>
          </a>
          {native ? (
            <a
              className="sidebar__link"
              href={SITE_URL}
              target="_blank"
              rel="noreferrer"
              aria-label={t('settings.about.siteAria')}
            >
              <Globe className="icon icon--sm" aria-hidden="true" />
              <span>{t('settings.about.site')}</span>
            </a>
          ) : (
            <a
              className="sidebar__link"
              href={ANDROID_APK_URL}
              download={ANDROID_APK_FILENAME}
              aria-label={t('settings.about.apkAria')}
            >
              <Download className="icon icon--sm" aria-hidden="true" />
              <span>{t('settings.about.apk')}</span>
            </a>
          )}
        </div>
      </aside>

      <div className="main-col">
        <header className="mobile-head">
          <Brand compact />
          <div className="mobile-head__links">
            <a
              className="head-link"
              href={AUTHOR_URL}
              target="_blank"
              rel="noreferrer"
              aria-label={t('settings.about.telegramAria', { handle: AUTHOR_HANDLE })}
              title={t('settings.about.telegramAria', { handle: AUTHOR_HANDLE })}
            >
              <Send className="icon icon--sm" aria-hidden="true" />
            </a>
            {native ? (
              <a
                className="head-link"
                href={SITE_URL}
                target="_blank"
                rel="noreferrer"
                aria-label={t('settings.about.siteAria')}
                title={t('settings.about.site')}
              >
                <Globe className="icon icon--sm" aria-hidden="true" />
              </a>
            ) : (
              <a
                className="head-link"
                href={ANDROID_APK_URL}
                download={ANDROID_APK_FILENAME}
                aria-label={t('settings.about.apkAria')}
                title={t('settings.about.apk')}
              >
                <Download className="icon icon--sm" aria-hidden="true" />
              </a>
            )}
          </div>
        </header>

        <main className="content">
          {!online ? (
            <div className="offline" role="status">
              <CloudOff className="icon icon--sm" aria-hidden="true" />
              <span>{t('offline.banner')}</span>
            </div>
          ) : null}
          <Outlet />
        </main>
      </div>

      <nav className="bottom-nav" aria-label={t('nav.primary')}>
        {NAV_ITEMS.map(({ to, key, Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `bottom-link${isActive ? ' bottom-link--active' : ''}`}
          >
            <Icon className="icon" aria-hidden="true" strokeWidth={1.5} />
            <span>{t(key)}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
