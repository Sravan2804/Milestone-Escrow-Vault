import { Link } from 'react-router-dom';
import { ExternalLink } from 'lucide-react';
import { VAULT_CONFIG } from '../../contracts/config';
import { explorerAddressUrl, truncateAddress } from '../../lib/format';

export function Footer() {
  return (
    <footer
      className="mt-16 border-t"
      style={{
        borderColor: 'var(--border-default)',
        backgroundColor: 'var(--bg-surface)',
      }}
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-8 text-xs sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="space-y-1">
          <p className="font-medium" style={{ color: 'var(--text-primary)' }}>
            Milestone Escrow Vault — Non-custodial escrow on Base Sepolia testnet
          </p>
          <p style={{ color: 'var(--text-secondary)' }}>
            No backend or database. Optional titles and notes stay strictly in this browser.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4">
          <Link to="/guide" className="font-medium underline" style={{ color: 'var(--text-secondary)' }}>
            Guide & FAQ
          </Link>
          <Link to="/escrow/0" className="font-medium underline" style={{ color: 'var(--text-secondary)' }}>
            Escrow #0
          </Link>
          <a
            href={explorerAddressUrl(VAULT_CONFIG.contractAddress)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-mono font-medium underline"
            style={{ color: 'var(--accent)' }}
          >
            {truncateAddress(VAULT_CONFIG.contractAddress, 6, 4)}
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </footer>
  );
}
