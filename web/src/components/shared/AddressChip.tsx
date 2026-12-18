import { useState } from 'react';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { explorerAddressUrl, truncateAddress } from '../../lib/format';

export interface AddressChipProps {
  address: string;
  isYou?: boolean;
  label?: string;
  truncate?: boolean;
  head?: number;
  tail?: number;
  showExplorerLink?: boolean;
}

export function AddressChip({
  address,
  isYou = false,
  label,
  truncate = true,
  head = 6,
  tail = 4,
  showExplorerLink = true,
}: AddressChipProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard may be blocked in non-HTTPS contexts.
    }
  };

  return (
    <span className="inline-flex max-w-full items-center gap-1.5">
      {label ? (
        <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </span>
      ) : null}
      <span
        className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-xs tabular-nums"
        style={{
          backgroundColor: 'var(--bg-subtle)',
          borderColor: 'var(--border-default)',
          color: 'var(--text-primary)',
        }}
        title={address}
      >
        <span>{truncate ? truncateAddress(address, head, tail) : address}</span>
        <button
          type="button"
          onClick={() => void handleCopy()}
          aria-label={`Copy address ${address}`}
          className="rounded p-0.5 transition-colors hover:bg-[var(--bg-surface)]"
          style={{ color: copied ? 'var(--status-settled-dot)' : 'var(--text-muted)' }}
        >
          {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
        </button>
        {showExplorerLink ? (
          <a
            href={explorerAddressUrl(address)}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`View ${address} on Blockscout`}
            className="rounded p-0.5 transition-colors hover:bg-[var(--bg-surface)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <ExternalLink className="h-3 w-3" />
          </a>
        ) : null}
      </span>
      {isYou ? (
        <span
          className="rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide"
          style={{
            backgroundColor: 'var(--accent-soft)',
            color: 'var(--accent)',
          }}
        >
          You
        </span>
      ) : null}
    </span>
  );
}
