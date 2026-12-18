import { ExternalLink } from 'lucide-react';
import { VAULT_CONFIG } from '../../contracts/config';
import type { EscrowEventEntry } from '../../contracts/types';
import { explorerAddressUrl, explorerTxUrl } from '../../lib/format';

export function EscrowEventLog({
  events,
  unavailable,
}: {
  events: EscrowEventEntry[];
  unavailable: boolean;
}) {
  return (
    <section className="surface-card rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
          On-chain Activity
        </h2>
        <a
          href={explorerAddressUrl(VAULT_CONFIG.contractAddress)}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-xs font-medium underline"
          style={{ color: 'var(--accent)' }}
        >
          Contract on Blockscout
          <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {unavailable ? (
        <p className="mt-3 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Activity log lookup was limited by the public RPC. View full event history on{' '}
          <a
            href={explorerAddressUrl(VAULT_CONFIG.contractAddress)}
            target="_blank"
            rel="noopener noreferrer"
            className="underline"
            style={{ color: 'var(--accent)' }}
          >
            Base Sepolia Blockscout
          </a>
          .
        </p>
      ) : events.length === 0 ? (
        <p className="mt-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
          No decoded events returned for this escrow yet.
        </p>
      ) : (
        <ol
          className="mt-3 divide-y text-xs"
          style={{ borderColor: 'var(--border-default)' }}
        >
          {events.map((ev) => (
            <li
              key={ev.id}
              className="flex flex-col gap-1 py-2.5 sm:flex-row sm:items-center sm:justify-between"
              style={{ borderColor: 'var(--border-default)' }}
            >
              <div>
                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {ev.label}
                </span>
                <span className="ml-2" style={{ color: 'var(--text-secondary)' }}>
                  {ev.detail}
                </span>
              </div>
              <a
                href={explorerTxUrl(ev.txHash)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 font-mono text-[11px] underline"
                style={{ color: 'var(--accent)' }}
              >
                Block {ev.blockNumber.toString()}
                <ExternalLink className="h-3 w-3" />
              </a>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
