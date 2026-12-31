import { Link } from 'react-router-dom';
import { House } from 'lucide-react';
import { useI18n } from '../i18n/useI18n';

export function NotFoundPage() {
  const { t } = useI18n();
  return (
    <div className="not-found">
      <section className="panel empty not-found__panel">
        <p className="t-display not-found__code" aria-hidden="true">
          404
        </p>
        <h1 className="t-h2">{t('notFound.title')}</h1>
        <p className="t-body muted empty__text">{t('notFound.text')}</p>
        <Link to="/" className="btn btn--primary">
          <House className="icon icon--sm" aria-hidden="true" />
          {t('notFound.home')}
        </Link>
      </section>
    </div>
  );
}
