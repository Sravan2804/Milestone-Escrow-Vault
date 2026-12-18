import { useState } from 'react';
import { Check, Copy, Link2, Share2 } from 'lucide-react';
import { buildEscrowShareUrl, buildInviteMessage } from '../../lib/invite';

export interface InvitePanelProps {
  escrowId: bigint;
  totalFormatted: string;
  symbol: string;
  escrowTitle?: string;
  compact?: boolean;
}

export function InvitePanel({
  escrowId,
  totalFormatted,
  symbol,
  escrowTitle,
  compact = false,
}: InvitePanelProps) {
  const [copiedKey, setCopiedKey] = useState<'link' | 'provider' | 'arbiter' | null>(null);
  const url = buildEscrowShareUrl(escrowId);

  const copy = async (key: 'link' | 'provider' | 'arbiter', text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard may be blocked in restricted contexts.
    }
  };

  const providerMsg = buildInviteMessage({
    escrowId,
    role: 'provider',
    totalFormatted,
    symbol,
    escrowTitle,
    url,
  });

  const arbiterMsg = buildInviteMessage({
    escrowId,
    role: 'arbiter',
    totalFormatted,
    symbol,
    escrowTitle,
    url,
  });

  return (
    <div
      className={compact ? 'flex flex-wrap gap-2' : 'surface-card rounded-xl p-5'}
    >
      {!compact ? (
        <div className="mb-3">
          <div className="flex items-center gap-2">
            <Share2 className="h-4 w-4" style={{ color: 'var(--accent)' }} />
            <h3 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
              Invite Provider &amp; Arbiter
            </h3>
          </div>
          <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Your provider must connect their wallet and click <strong>Accept Escrow</strong> before you can fund it.
          </p>
        </div>
      ) : null}

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => void copy('link', url)}
          className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
        >
          {copiedKey === 'link' ? (
            <Check className="h-3.5 w-3.5" style={{ color: 'var(--status-settled-dot)' }} />
          ) : (
            <Link2 className="h-3.5 w-3.5" />
          )}
          {copiedKey === 'link' ? 'Link copied' : 'Copy escrow link'}
        </button>

        <button
          type="button"
          onClick={() => void copy('provider', providerMsg)}
          className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
        >
          {copiedKey === 'provider' ? (
            <Check className="h-3.5 w-3.5" style={{ color: 'var(--status-settled-dot)' }} />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          {copiedKey === 'provider' ? 'Copied Provider invite' : 'Copy Provider invite'}
        </button>

        <button
          type="button"
          onClick={() => void copy('arbiter', arbiterMsg)}
          className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
        >
          {copiedKey === 'arbiter' ? (
            <Check className="h-3.5 w-3.5" style={{ color: 'var(--status-settled-dot)' }} />
          ) : (
            <Copy className="h-3.5 w-3.5" />
          )}
          {copiedKey === 'arbiter' ? 'Copied Arbiter invite' : 'Copy Arbiter invite'}
        </button>
      </div>
    </div>
  );
}
