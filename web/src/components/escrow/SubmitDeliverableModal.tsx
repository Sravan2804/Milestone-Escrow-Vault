import { useEffect, useState } from 'react';
import { Check, Copy, Loader2, X } from 'lucide-react';
import type { Hex } from 'viem';
import { hashDeliverableText, validateRawBytes32 } from '../../lib/hash';

export interface SubmitDeliverableModalProps {
  open: boolean;
  milestoneNumber: number;
  busy?: boolean;
  onClose: () => void;
  onSubmit: (deliverableHash: Hex, localReference?: string) => void;
}

export function SubmitDeliverableModal({
  open,
  milestoneNumber,
  busy = false,
  onClose,
  onSubmit,
}: SubmitDeliverableModalProps) {
  const [mode, setMode] = useState<'text' | 'raw'>('text');
  const [textInput, setTextInput] = useState('');
  const [rawInput, setRawInput] = useState('');
  const [saveLocally, setSaveLocally] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode('text');
    setTextInput('');
    setRawInput('');
    setSaveLocally(true);
    setCopied(false);
  }, [open, milestoneNumber]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, busy, onClose]);

  if (!open) return null;

  const hashResult =
    mode === 'text' ? hashDeliverableText(textInput) : validateRawBytes32(rawInput);

  const handleCopyHash = async () => {
    if (!hashResult.ok) return;
    try {
      await navigator.clipboard.writeText(hashResult.hash);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // Ignore clipboard failure.
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hashResult.ok || busy) return;
    onSubmit(
      hashResult.hash,
      mode === 'text' && saveLocally ? textInput.trim() : undefined,
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="submit-deliverable-title"
    >
      <div
        className="absolute inset-0 bg-slate-950/50"
        onClick={() => {
          if (!busy) onClose();
        }}
        aria-hidden="true"
      />
      <form
        onSubmit={handleFormSubmit}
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
              id="submit-deliverable-title"
              className="text-base font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              Submit Deliverable — Milestone #{milestoneNumber}
            </h2>
            <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Submitting locks a tamper-proof hash on-chain and starts the client review window.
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

        <div
          className="mt-4 inline-flex rounded-lg border p-0.5"
          style={{ borderColor: 'var(--border-default)', backgroundColor: 'var(--bg-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setMode('text')}
            className="rounded-md px-3 py-1.5 text-xs font-semibold"
            style={{
              backgroundColor: mode === 'text' ? 'var(--bg-surface)' : 'transparent',
              color: mode === 'text' ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            Hash URL / Text
          </button>
          <button
            type="button"
            onClick={() => setMode('raw')}
            className="rounded-md px-3 py-1.5 text-xs font-semibold"
            style={{
              backgroundColor: mode === 'raw' ? 'var(--bg-surface)' : 'transparent',
              color: mode === 'raw' ? 'var(--text-primary)' : 'var(--text-secondary)',
            }}
          >
            Raw bytes32 Hash
          </button>
        </div>

        {mode === 'text' ? (
          <div className="mt-4 space-y-3">
            <div>
              <label
                htmlFor="deliverable-text-input"
                className="block text-xs font-medium"
                style={{ color: 'var(--text-secondary)' }}
              >
                IPFS CID, GitHub PR, or deliverable URL
              </label>
              <input
                id="deliverable-text-input"
                type="text"
                value={textInput}
                onChange={(e) => setTextInput(e.target.value)}
                placeholder="https://github.com/org/repo/pull/42"
                className="field-input mt-1.5"
              />
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={saveLocally}
                onChange={(e) => setSaveLocally(e.target.checked)}
                className="rounded border"
              />
              <span>Remember this reference on this device only (never stored on-chain)</span>
            </label>
          </div>
        ) : (
          <div className="mt-4">
            <label
              htmlFor="deliverable-raw-input"
              className="block text-xs font-medium"
              style={{ color: 'var(--text-secondary)' }}
            >
              32-byte keccak256 hash (0x + 64 hex chars)
            </label>
            <input
              id="deliverable-raw-input"
              type="text"
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder="0x..."
              className="field-input mt-1.5 font-mono text-xs"
            />
          </div>
        )}

        <div
          className="mt-4 rounded-lg border p-3"
          style={{
            backgroundColor: 'var(--bg-subtle)',
            borderColor: 'var(--border-default)',
          }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
              On-chain bytes32 preview
            </span>
            {hashResult.ok ? (
              <button
                type="button"
                onClick={() => void handleCopyHash()}
                className="inline-flex items-center gap-1 text-[11px] font-medium"
                style={{ color: 'var(--accent)' }}
              >
                {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                {copied ? 'Copied' : 'Copy'}
              </button>
            ) : null}
          </div>
          {hashResult.ok ? (
            <p
              className="mt-1 break-all font-mono text-xs"
              style={{ color: 'var(--text-primary)' }}
            >
              {hashResult.hash}
            </p>
          ) : (
            <p className="mt-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              {textInput || rawInput ? hashResult.error : 'Waiting for input…'}
            </p>
          )}
        </div>

        <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Only the hash is stored on-chain. Be sure to send the actual link or files to the client directly too.
        </p>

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
            disabled={!hashResult.ok || busy}
            className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-semibold"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            {busy ? 'Submitting…' : 'Submit Deliverable'}
          </button>
        </div>
      </form>
    </div>
  );
}
