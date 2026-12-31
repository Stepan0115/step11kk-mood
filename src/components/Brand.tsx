import { Link } from 'react-router-dom';
import { useI18n } from '../i18n/useI18n';

interface BrandProps {
  /** Внутри сайдбара — уменьшенный вариант. */
  compact?: boolean;
  /** Без ссылки (например, на онбординге). */
  asLink?: boolean;
}

export function Brand({ compact = false, asLink = true }: BrandProps) {
  const { t } = useI18n();
  const content = (
    <>
      <img
        className="brand__icon"
        src={`${import.meta.env.BASE_URL}icons/icon-192.png`}
        alt=""
        width={compact ? 36 : 44}
        height={compact ? 36 : 44}
        draggable={false}
      />
      <span className="brand__text">
        <span className="wordmark">Step11kk Mood</span>
        <span className="wordmark__descriptor">{t('brand.tagline')}</span>
      </span>
    </>
  );
  if (!asLink) return <div className={`brand${compact ? ' brand--compact' : ''}`}>{content}</div>;
  return (
    <Link to="/" className={`brand${compact ? ' brand--compact' : ''}`} aria-label="Step11kk Mood">
      {content}
    </Link>
  );
}
