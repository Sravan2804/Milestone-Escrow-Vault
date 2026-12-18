import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Info,
  Loader2,
  X,
} from 'lucide-react';
import { explorerTxUrl } from '../../lib/format';

export type ToastTone = 'info' | 'pending' | 'success' | 'warning' | 'error';

export interface ToastInput {
  tone: ToastTone;
  title: string;
  message?: string;
  txHash?: string;
  autoDismissMs?: number;
}

interface ToastItem extends ToastInput {
  id: string;
}

interface ToastContextValue {
  pushToast: (input: ToastInput) => string;
  updateToast: (id: string, patch: Partial<ToastInput>) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  useEffect(() => {
    const timers = timersRef.current;
    return () => {
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
    };
  }, []);

  const clearTimer = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing !== undefined) {
      window.clearTimeout(existing);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissToast = useCallback(
    (id: string) => {
      clearTimer(id);
      setToasts((prev) => prev.filter((item) => item.id !== id));
    },
    [clearTimer],
  );

  const scheduleAutoDismiss = useCallback(
    (id: string, ms?: number) => {
      clearTimer(id);
      if (ms && ms > 0) {
        const timer = window.setTimeout(() => {
          dismissToast(id);
        }, ms);
        timersRef.current.set(id, timer);
      }
    },
    [clearTimer, dismissToast],
  );

  const pushToast = useCallback(
    (input: ToastInput) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const item: ToastItem = { ...input, id };
      setToasts((prev) => [...prev.slice(-3), item]);
      const dismissMs =
        input.autoDismissMs ??
        (input.tone === 'pending' ? 0 : input.tone === 'error' ? 9000 : 5500);
      scheduleAutoDismiss(id, dismissMs);
      return id;
    },
    [scheduleAutoDismiss],
  );

  const updateToast = useCallback(
    (id: string, patch: Partial<ToastInput>) => {
      setToasts((prev) =>
        prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
      );
      if (patch.autoDismissMs !== undefined) {
        scheduleAutoDismiss(id, patch.autoDismissMs);
      } else if (patch.tone && patch.tone !== 'pending') {
        scheduleAutoDismiss(id, patch.tone === 'error' ? 9000 : 6000);
      }
    },
    [scheduleAutoDismiss],
  );

  const value = useMemo(
    () => ({ pushToast, updateToast, dismissToast }),
    [pushToast, updateToast, dismissToast],
  );

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-live="polite"
        aria-relevant="additions text"
        className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-[calc(100vw-2rem)] max-w-sm flex-col gap-2.5"
      >
        {toasts.map((toast) => (
          <ToastCard key={toast.id} toast={toast} onDismiss={dismissToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastCard({
  toast,
  onDismiss,
}: {
  toast: ToastItem;
  onDismiss: (id: string) => void;
}) {
  const icon =
    toast.tone === 'pending' ? (
      <Loader2
        className="mt-0.5 h-4 w-4 shrink-0 animate-spin"
        style={{ color: 'var(--status-funded-dot)' }}
      />
    ) : toast.tone === 'success' ? (
      <CheckCircle2
        className="mt-0.5 h-4 w-4 shrink-0"
        style={{ color: 'var(--status-settled-dot)' }}
      />
    ) : toast.tone === 'warning' ? (
      <AlertCircle
        className="mt-0.5 h-4 w-4 shrink-0"
        style={{ color: 'var(--status-submitted-dot)' }}
      />
    ) : toast.tone === 'error' ? (
      <AlertCircle
        className="mt-0.5 h-4 w-4 shrink-0"
        style={{ color: 'var(--status-disputed-dot)' }}
      />
    ) : (
      <Info
        className="mt-0.5 h-4 w-4 shrink-0"
        style={{ color: 'var(--text-secondary)' }}
      />
    );

  return (
    <div
      role="status"
      className="pointer-events-auto flex items-start gap-3 rounded-xl border p-3.5 text-sm"
      style={{
        backgroundColor: 'var(--bg-elevated)',
        borderColor: 'var(--border-strong)',
        boxShadow: 'var(--shadow-md)',
      }}
    >
      {icon}
      <div className="min-w-0 flex-1">
        <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
          {toast.title}
        </p>
        {toast.message ? (
          <p className="mt-0.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {toast.message}
          </p>
        ) : null}
        {toast.txHash ? (
          <a
            href={explorerTxUrl(toast.txHash)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium underline"
            style={{ color: 'var(--accent)' }}
          >
            View on Blockscout
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
      </div>
      <button
        type="button"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss notification"
        className="rounded-md p-1 transition-colors hover:bg-[var(--bg-subtle)]"
        style={{ color: 'var(--text-muted)' }}
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within ToastProvider');
  }
  return ctx;
}
