import { Check, XCircle } from 'lucide-react';
import { EscrowStatus, type EscrowStatusValue } from '../../contracts/types';

const STEPS = [
  { status: EscrowStatus.Created, label: 'Created' },
  { status: EscrowStatus.Accepted, label: 'Accepted' },
  { status: EscrowStatus.Funded, label: 'Funded' },
  { status: EscrowStatus.Completed, label: 'Completed' },
] as const;

export function LifecycleStepper({
  status,
  nextStepSummary,
}: {
  status: EscrowStatusValue;
  nextStepSummary: string;
}) {
  const isCancelled = status === EscrowStatus.Cancelled;

  return (
    <div className="surface-card rounded-xl p-5">
      {isCancelled ? (
        <div
          className="flex items-center gap-2 text-sm font-semibold"
          style={{ color: 'var(--status-cancelled-fg)' }}
        >
          <XCircle className="h-4 w-4" />
          <span>Escrow cancelled before funding — no funds were locked.</span>
        </div>
      ) : (
        <ol className="grid grid-cols-2 gap-x-4 gap-y-3 sm:flex sm:flex-nowrap sm:items-center sm:gap-x-0">
          {STEPS.map((step, idx) => {
            const done = status > step.status || status === EscrowStatus.Completed;
            const current = status === step.status && status !== EscrowStatus.Completed;
            return (
              <li
                key={step.status}
                className="flex items-center sm:flex-1 last:flex-none"
              >
                <div className="flex items-center gap-2">
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-xs font-medium tabular-nums"
                    style={{
                      backgroundColor: done
                        ? 'var(--status-settled-dot)'
                        : current
                          ? 'var(--accent)'
                          : 'var(--bg-subtle)',
                      color: done || current ? 'var(--accent-text)' : 'var(--text-muted)',
                    }}
                  >
                    {done ? <Check className="h-3.5 w-3.5" strokeWidth={1.75} /> : idx + 1}
                  </span>
                  <span
                    className="text-xs font-medium whitespace-nowrap sm:text-sm"
                    style={{
                      color: current || done ? 'var(--text-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {step.label}
                  </span>
                </div>
                {idx < STEPS.length - 1 ? (
                  <div
                    className="mx-3 hidden h-px flex-1 sm:block"
                    style={{
                      backgroundColor: done
                        ? 'var(--status-settled-dot)'
                        : 'var(--border-default)',
                    }}
                    aria-hidden="true"
                  />
                ) : null}
              </li>
            );
          })}
        </ol>
      )}

      <p
        className="mt-3 border-t pt-3 text-xs leading-relaxed sm:text-sm"
        style={{
          borderColor: 'var(--border-default)',
          color: 'var(--text-secondary)',
        }}
      >
        <strong style={{ color: 'var(--text-primary)' }}>Next:</strong> {nextStepSummary}
      </p>
    </div>
  );
}
