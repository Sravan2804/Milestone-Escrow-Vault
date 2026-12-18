import { useEffect, useState } from 'react';
import { Loader2, X } from 'lucide-react';
import { formatUnits } from 'viem';
import type { TokenMeta } from '../../contracts/types';
import { formatTokenAmount, parseTokenAmount } from '../../lib/format';
import { computeSplitByBps, computeSplitByProviderAmount } from '../../lib/validation';

export interface ResolveDisputeModalProps {
  open: boolean;
  milestoneNumber: number;
  amount: bigint;
  tokenMeta: TokenMeta;
  busy?: boolean;
  onClose: () => void;
  onResolve: (providerAmount: bigint) => void;
}

export function ResolveDisputeModal({
  open,
  milestoneNumber,
  amount,
  tokenMeta,
  busy = false,
  onClose,
  onResolve,
}: ResolveDisputeModalProps) {
  const [bps, setBps] = useState(5000);
  const [customProviderText, setCustomProviderText] = useState(() =>
    formatUnits((amount * 5000n) / 10000n, tokenMeta.decimals),
  );
  const [inputMode, setInputMode] = useState<'slider' | 'exact'>('slider');

  useEffect(() => {
    if (open) {
      setBps(5000);
      setInputMode('slider');
      setCustomProviderText(
        formatUnits((amount * 5000n) / 10000n, tokenMeta.decimals),
      );
    }
  }, [open, amount, tokenMeta.decimals]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const sliderSplit = computeSplitByBps(amount, bps);

  let validSplit: { providerAmount: bigint; clientAmount: bigint } | null = sliderSplit;
  let exactError: string | null = null;

const ZERO_DECIMAL_RE = /^0+(\.0+)?$/;

  if (inputMode === 'exact') {
    const trimmed = customProviderText.trim();
    if (ZERO_DECIMAL_RE.test(trimmed)) {
      validSplit = { providerAmount: 0n, clientAmount: amount };
    } else {
      const parsed = parseTokenAmount(trimmed, tokenMeta.decimals);
      if (!parsed.ok) {
        exactError = parsed.error;
        validSplit = null;
      } else {
        const checked = computeSplitByProviderAmount(amount, parsed.value);
        if (!checked.ok) {
          exactError = checked.error;
          validSplit = null;
        } else {
          validSplit = {
            providerAmount: checked.providerAmount,
            clientAmount: checked.clientAmount,
          };
        }
      }
    }
  }

  const applyPreset = (nextBps: number) => {
    setInputMode('slider');
    setBps(nextBps);
    const next = computeSplitByBps(amount, nextBps);
    setCustomProviderText(formatUnits(next.providerAmount, tokenMeta.decimals));
  };

  const handleSliderChange = (nextBps: number) => {
    setInputMode('slider');
    setBps(nextBps);
    const next = computeSplitByBps(amount, nextBps);
    setCustomProviderText(formatUnits(next.providerAmount, tokenMeta.decimals));
  };

  const handleExactChange = (val: string) => {
    setInputMode('exact');
    setCustomProviderText(val);
    const trimmed = val.trim();
    if (ZERO_DECIMAL_RE.test(trimmed)) {
      setBps(0);
      return;
    }
    const parsed = parseTokenAmount(trimmed, tokenMeta.decimals);
    if (parsed.ok && parsed.value <= amount && amount > 0n) {
      setBps(Number((parsed.value * 10000n) / amount));
    }
  };

  const providerTenths =
    validSplit && amount > 0n ? (validSplit.providerAmount * 1000n) / amount : 0n;
  const clientTenths = 1000n - providerTenths;
  const fmtTenths = (t: bigint) => `${(t / 10n).toString()}.${(t % 10n).toString()}`;
  const providerPct = fmtTenths(providerTenths);
  const clientPct = fmtTenths(clientTenths);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="resolve-dispute-title"
    >
      <div
        className="absolute inset-0 bg-slate-950/50"
        onClick={() => {
          if (!busy) onClose();
        }}
        aria-hidden="true"
      />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (validSplit && !busy) onResolve(validSplit.providerAmount);
        }}
        className="relative z-10 w-full max-w-lg rounded-xl border p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-default)',
          boxShadow: 'var(--shadow-md)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="resolve-dispute-title"
              className="text-base font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              Resolve Dispute — Milestone #{milestoneNumber}
            </h2>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Total milestone value:{' '}
              <span className="font-mono font-semibold tabular-nums">
                {formatTokenAmount(amount, tokenMeta.decimals, 6)} {tokenMeta.symbol}
              </span>
              . Client automatically receives the exact remainder (zero dust).
            </p>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-md p-1 transition-colors hover:bg-[var(--bg-subtle)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex flex-wrap gap-2">
          {[
            { label: '0% (Full Client)', bps: 0 },
            { label: '50 / 50 Split', bps: 5000 },
            { label: '100% (Full Provider)', bps: 10000 },
          ].map((preset) => (
            <button
              key={preset.bps}
              type="button"
              onClick={() => applyPreset(preset.bps)}
              className="rounded-md border px-3 py-1.5 text-xs font-medium"
              style={{
                borderColor: bps === preset.bps && inputMode === 'slider' ? 'var(--accent)' : 'var(--border-default)',
                backgroundColor: bps === preset.bps && inputMode === 'slider' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                color: bps === preset.bps && inputMode === 'slider' ? 'var(--accent)' : 'var(--text-secondary)',
              }}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between text-xs font-medium">
            <span style={{ color: 'var(--text-secondary)' }}>Provider share ({providerPct}%)</span>
            <span style={{ color: 'var(--text-secondary)' }}>Client share ({clientPct}%)</span>
          </div>
          <input
            type="range"
            min={0}
            max={10000}
            step={50}
            value={bps}
            aria-label="Provider share percentage slider"
            onChange={(e) => handleSliderChange(Number(e.target.value))}
            className="split-slider w-full"
          />
        </div>

        <div className="mt-4">
          <label
            htmlFor="exact-provider-share"
            className="block text-xs font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            Exact provider amount ({tokenMeta.symbol})
          </label>
          <input
            id="exact-provider-share"
            type="text"
            inputMode="decimal"
            value={customProviderText}
            onChange={(e) => handleExactChange(e.target.value)}
            className="field-input mt-1.5 font-mono text-xs tabular-nums"
          />
          {exactError ? (
            <p className="mt-1 text-xs" style={{ color: 'var(--status-disputed-fg)' }}>
              {exactError}
            </p>
          ) : null}
        </div>

        {validSplit ? (
          <div
            className="mt-4 grid grid-cols-2 gap-3 rounded-lg border p-3.5 text-xs"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-default)',
            }}
          >
            <div>
              <span className="block" style={{ color: 'var(--text-secondary)' }}>
                Provider receives
              </span>
              <span
                className="mt-0.5 block font-mono text-sm font-semibold tabular-nums"
                style={{ color: 'var(--text-primary)' }}
              >
                {formatTokenAmount(validSplit.providerAmount, tokenMeta.decimals, 6)}{' '}
                {tokenMeta.symbol}
              </span>
              <span className="mt-0.5 block font-mono text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {validSplit.providerAmount.toString()} {tokenMeta.decimals === 18 ? 'wei' : 'units'}
              </span>
            </div>
            <div>
              <span className="block" style={{ color: 'var(--text-secondary)' }}>
                Client receives
              </span>
              <span
                className="mt-0.5 block font-mono text-sm font-semibold tabular-nums"
                style={{ color: 'var(--text-primary)' }}
              >
                {formatTokenAmount(validSplit.clientAmount, tokenMeta.decimals, 6)}{' '}
                {tokenMeta.symbol}
              </span>
              <span className="mt-0.5 block font-mono text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {validSplit.clientAmount.toString()} {tokenMeta.decimals === 18 ? 'wei' : 'units'}
              </span>
            </div>
            <div
              className="col-span-2 border-t pt-2 font-mono text-[11px] tabular-nums"
              style={{ borderColor: 'var(--border-default)', color: 'var(--text-muted)' }}
            >
              Sum check: {(validSplit.providerAmount + validSplit.clientAmount).toString()} / {amount.toString()} {tokenMeta.decimals === 18 ? 'wei' : 'units'} (0 dust)
            </div>
          </div>
        ) : null}

        <div className="mt-6 flex flex-wrap justify-end gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onClose}
            className="btn-secondary rounded-lg px-4 py-2 text-sm font-medium"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!validSplit || busy}
            className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {busy ? 'Resolving…' : 'Confirm Resolution'}
          </button>
        </div>
      </form>
    </div>
  );
}
