import { useEffect } from 'react';
import { useConnect } from 'wagmi';
import { ExternalLink, Wallet, X } from 'lucide-react';

export function ConnectWalletModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { connectors, connect, isPending, error, reset } = useConnect();

  useEffect(() => {
    if (!open) return;
    reset();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, reset]);

  if (!open) return null;

  const hasInjected =
    typeof window !== 'undefined' &&
    Boolean((window as unknown as { ethereum?: unknown }).ethereum);
  const hasAnyConnector = hasInjected || connectors.some((c) => c.id !== 'injected');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="connect-wallet-title"
    >
      <div
        className="absolute inset-0 bg-slate-950/50"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        className="relative z-10 w-full max-w-sm rounded-xl border p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-default)',
          boxShadow: 'var(--shadow-md)',
        }}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2
              id="connect-wallet-title"
              className="text-base font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              Connect a wallet
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
              Browser wallets on Base Sepolia. You can inspect all live escrows without connecting.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close wallet dialog"
            className="rounded-md p-1 transition-colors hover:bg-[var(--bg-subtle)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-2.5">
          {connectors.map((connector) => {
            const disabled = isPending || (!hasInjected && connector.id === 'injected');
            return (
            <button
              key={connector.uid}
              type="button"
              disabled={disabled}
              onClick={() => {
                connect(
                  { connector },
                  {
                    onSuccess: () => onClose(),
                  },
                );
              }}
              className="flex w-full items-center justify-between rounded-lg border px-4 py-3 text-left text-sm font-medium transition-colors hover:bg-[var(--bg-subtle)] disabled:opacity-50"
              style={{
                borderColor: 'var(--border-default)',
                color: 'var(--text-primary)',
              }}
            >
              <span className="flex items-center gap-2.5">
                <Wallet className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                {connector.name === 'Injected'
                  ? 'Browser Wallet (MetaMask, Rabby, Coinbase)'
                  : connector.name}
              </span>
              <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {isPending ? 'Opening…' : 'Connect'}
              </span>
            </button>
            );
          })}
        </div>

        {!hasAnyConnector ? (
          <div
            className="mt-4 rounded-lg border p-3 text-xs leading-relaxed"
            style={{
              backgroundColor: 'var(--bg-subtle)',
              borderColor: 'var(--border-default)',
              color: 'var(--text-secondary)',
            }}
          >
            No browser wallet extension was detected. Install a wallet to create or sign escrow actions:
            <div className="mt-2 flex flex-wrap gap-3">
              <a
                href="https://rabby.io/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium underline"
                style={{ color: 'var(--accent)' }}
              >
                Rabby <ExternalLink className="h-3 w-3" />
              </a>
              <a
                href="https://metamask.io/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-medium underline"
                style={{ color: 'var(--accent)' }}
              >
                MetaMask <ExternalLink className="h-3 w-3" />
              </a>
            </div>
          </div>
        ) : null}

        {error ? (
          <p
            className="mt-3 rounded-lg px-3 py-2 text-xs"
            style={{
              backgroundColor: 'var(--status-disputed-bg)',
              color: 'var(--status-disputed-fg)',
            }}
          >
            {error.message.toLowerCase().includes('rejected')
              ? 'Connection cancelled in wallet.'
              : error.message}
          </p>
        ) : null}
      </div>
    </div>
  );
}
