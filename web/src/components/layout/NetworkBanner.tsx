import { AlertTriangle } from 'lucide-react';

export function NetworkBanner({
  isWrongChain,
  onSwitchChain,
  isSwitching,
}: {
  isWrongChain: boolean;
  onSwitchChain: () => void;
  isSwitching: boolean;
}) {
  if (!isWrongChain) return null;

  return (
    <div
      className="border-b"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-default)',
      }}
    >
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        <div
          className="flex items-center gap-2 text-xs font-medium sm:text-sm"
          style={{ color: 'var(--text-primary)' }}
        >
          <AlertTriangle
            className="h-4 w-4 shrink-0"
            style={{ color: 'var(--status-submitted-dot)' }}
          />
          <span>
            Your wallet is on the wrong network. Switch to <strong>Base Sepolia</strong> (chain ID 84532) to send transactions.
          </span>
        </div>
        <button
          type="button"
          disabled={isSwitching}
          onClick={onSwitchChain}
          className="btn-primary rounded-md px-3 py-1.5 text-xs font-medium disabled:opacity-60"
        >
          {isSwitching ? 'Switching…' : 'Switch to Base Sepolia'}
        </button>
      </div>
    </div>
  );
}
