import { NavLink, Outlet } from 'react-router-dom';
import { CalendarDays, ChartColumn, CloudOff, House, SlidersHorizontal } from 'lucide-react';
import { useI18n } from '../i18n/useI18n';
import { Brand } from '../components/Brand';
import { useOnline } from './useToday';

const NAV_ITEMS = [
  { to: '/', key: 'nav.today', Icon: House, end: true },
  { to: '/history', key: 'nav.history', Icon: CalendarDays, end: false },
  { to: '/stats', key: 'nav.stats', Icon: ChartColumn, end: false },
  { to: '/settings', key: 'nav.settings', Icon: SlidersHorizontal, end: false },
] as const;

export function Layout() {
  const { t } = useI18n();
  const online = useOnline();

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
      </aside>

      <div className="main-col">
        <header className="mobile-head">
          <Brand compact />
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
