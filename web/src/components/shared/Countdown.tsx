import { useEffect, useRef } from 'react';
import { Clock } from 'lucide-react';
import { formatCountdown, formatTimestamp } from '../../lib/format';

export interface CountdownProps {
  deadline: bigint;
  chainNow: bigint;
  label?: string | null;
  onExpired?: () => void;
}

export function Countdown({ deadline, chainNow, label, onExpired }: CountdownProps) {
  const remaining = deadline - chainNow;
  const expired = remaining <= 0n;
  const isUrgent = !expired && remaining <= 3600n;
  const notifiedRef = useRef(false);

  useEffect(() => {
    if (expired && !notifiedRef.current) {
      notifiedRef.current = true;
      onExpired?.();
    }
    if (!expired) {
      notifiedRef.current = false;
    }
  }, [expired, onExpired]);

  const color = expired
    ? 'var(--status-submitted-fg)'
    : isUrgent
      ? 'var(--status-disputed-fg)'
      : 'var(--text-secondary)';
  const bg = expired
    ? 'var(--status-submitted-bg)'
    : isUrgent
      ? 'var(--status-disputed-bg)'
      : 'var(--bg-subtle)';

  return (
    <div
      className="inline-flex flex-wrap items-center gap-1.5 rounded-md px-2 py-1 text-xs"
      style={{ backgroundColor: bg, color }}
      title={`Exact deadline: ${formatTimestamp(deadline)}`}
    >
      <Clock className="h-3.5 w-3.5 shrink-0" />
      {label ? <span className="font-medium">{label}:</span> : null}
      <span className="font-mono font-semibold tabular-nums">
        {expired ? 'Window ended' : formatCountdown(remaining)}
      </span>
    </div>
  );
}
