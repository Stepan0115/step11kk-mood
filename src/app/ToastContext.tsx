import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { useI18n } from '../i18n/useI18n';

type ToastTone = 'success' | 'danger';

interface ToastItem {
  id: number;
  message: string;
  tone: ToastTone;
}

interface ToastContextValue {
  toast: (message: string, tone?: ToastTone) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const TOAST_TTL = 4000;
const TOAST_LIMIT = 3;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextId = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer) {
      clearTimeout(timer);
      timers.current.delete(id);
    }
    setToasts((list) => list.filter((item) => item.id !== id));
  }, []);

  const toast = useCallback(
    (message: string, tone: ToastTone = 'success') => {
      const id = nextId.current;
      nextId.current += 1;
      setToasts((list) => {
        const next = [...list, { id, message, tone }];
        // Не больше трёх тостов одновременно — старые убираем вместе с их таймерами.
        while (next.length > TOAST_LIMIT) {
          const dropped = next.shift();
          if (dropped) {
            const timer = timers.current.get(dropped.id);
            if (timer) {
              clearTimeout(timer);
              timers.current.delete(dropped.id);
            }
          }
        }
        return next;
      });
      const timer = setTimeout(() => {
        timers.current.delete(id);
        setToasts((list) => list.filter((item) => item.id !== id));
      }, TOAST_TTL);
      timers.current.set(id, timer);
    },
    [],
  );

  const value = useMemo<ToastContextValue>(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <ToastRegion toasts={toasts} onDismiss={dismiss} />
    </ToastContext.Provider>
  );
}

function ToastRegion({ toasts, onDismiss }: { toasts: ToastItem[]; onDismiss: (id: number) => void }) {
  const { t } = useI18n();
  return (
    <div className="toast-region" role="region" aria-live="polite" aria-label={t('brand.tagline')}>
      {toasts.map((item) => (
        <div key={item.id} className={`toast is-open${item.tone === 'danger' ? ' toast--danger' : ''}`} role="status">
          {item.tone === 'danger' ? (
            <CircleAlert className="icon icon--danger" aria-hidden="true" />
          ) : (
            <CircleCheck className="icon" aria-hidden="true" />
          )}
          <span className="toast__text">{item.message}</span>
          <button
            type="button"
            className="toast__close"
            onClick={() => onDismiss(item.id)}
            aria-label={t('common.dismiss')}
          >
            <X className="icon icon--sm" aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
