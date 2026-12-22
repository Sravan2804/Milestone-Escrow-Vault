import { useEffect, useRef, useState } from 'react';
import { isAddress, type Address } from 'viem';
import { baseSepolia } from 'viem/chains';
import { usePublicClient } from 'wagmi';
import { ArrowDownToLine, Loader2, Search, Wallet, X } from 'lucide-react';
import { NATIVE_ETH_ADDRESS, VAULT_CONFIG } from '../../contracts/config';
import { milestoneEscrowVaultAbi } from '../../contracts/milestoneEscrowVaultAbi';
import type { ClaimableTokenItem } from '../../contracts/types';
import { useVaultWrite } from '../../hooks/useVaultWrite';
import { formatTokenAmount } from '../../lib/format';
import { TokenAmount } from '../shared/TokenAmount';

export interface WithdrawDrawerProps {
  open: boolean;
  onClose: () => void;
  account?: Address;
  isWrongChain: boolean;
  onSwitchChain: () => void;
  onOpenConnect: () => void;
  items: ClaimableTokenItem[];
  isLoading: boolean;
  customTokens: Address[];
  onAddCustomToken: (address: Address) => void;
  onWithdrawn?: () => void;
}

export function WithdrawDrawer({
  open,
  onClose,
  account,
  isWrongChain,
  onSwitchChain: _onSwitchChain,
  onOpenConnect,
  items,
  isLoading,
  customTokens,
  onAddCustomToken,
  onWithdrawn,
}: WithdrawDrawerProps) {
  const { executeWrite, isPending } = useVaultWrite();
  const publicClient = usePublicClient({ chainId: VAULT_CONFIG.chainId });
  const [tokenInput, setTokenInput] = useState('');
  const [inputError, setInputError] = useState<string | null>(null);
  const [checkingToken, setCheckingToken] = useState(false);
  const [withdrawingToken, setWithdrawingToken] = useState<string | null>(null);
  const checkVersionRef = useRef(0);

  useEffect(() => {
    if (!open) {
      checkVersionRef.current += 1;
      setCheckingToken(false);
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const nonZero = items.filter((i) => i.amount > 0n);
  const ethItem = items.find(
    (i) => i.token.address.toLowerCase() === NATIVE_ETH_ADDRESS.toLowerCase(),
  );

  const visibleItems =
    nonZero.length > 0
      ? items.filter(
          (i) =>
            i.amount > 0n ||
            i.token.isNative ||
            customTokens.some((c) => c.toLowerCase() === i.token.address.toLowerCase()),
        )
      : items.filter(
          (i) =>
            i.token.isNative ||
            customTokens.some((c) => c.toLowerCase() === i.token.address.toLowerCase()),
        );
  const fallbackVisible = visibleItems.length > 0 ? visibleItems : ethItem ? [ethItem] : [];

  const handleWithdraw = async (item: ClaimableTokenItem) => {
    setWithdrawingToken(item.token.address);
    try {
      const amountLabel = `${formatTokenAmount(item.amount, item.token.decimals, 6)} ${item.token.symbol}`;
      const res = await executeWrite({
        actionLabel: `Withdraw ${amountLabel}`,
        successTitle: 'Withdrawal confirmed',
        successMessage: `${amountLabel} has been transferred to your wallet.`,
        write: (writeContractAsync) =>
          writeContractAsync({
            address: VAULT_CONFIG.contractAddress,
            abi: milestoneEscrowVaultAbi,
            functionName: 'withdraw',
            args: [item.token.address],
            chain: baseSepolia,
            chainId: baseSepolia.id,
          }),
      });
      if (res) {
        onWithdrawn?.();
      }
    } finally {
      setWithdrawingToken(null);
    }
  };

  const handleCheckToken = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = tokenInput.trim();
    const reqVersion = ++checkVersionRef.current;

    if (!isAddress(trimmed, { strict: false })) {
      setCheckingToken(false);
      setInputError('Enter a valid 0x ERC-20 token address.');
      return;
    }
    if (publicClient) {
      setCheckingToken(true);
      try {
        const code = await publicClient.getCode({ address: trimmed as Address });
        if (reqVersion !== checkVersionRef.current) return;
        if (!code || code === '0x') {
          setInputError('No smart contract found at this address on Base Sepolia.');
          return;
        }
      } catch {
        if (reqVersion !== checkVersionRef.current) return;
        setInputError('Could not verify contract code on Base Sepolia right now.');
        return;
      } finally {
        if (reqVersion === checkVersionRef.current) {
          setCheckingToken(false);
        }
      }
    }
    if (reqVersion !== checkVersionRef.current) return;
    setInputError(null);
    onAddCustomToken(trimmed as Address);
    setTokenInput('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="withdraw-drawer-title"
    >
      <div
        className="absolute inset-0 bg-slate-950/45"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="relative z-10 flex h-full w-full max-w-md flex-col border-l"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-default)',
          boxShadow: 'var(--shadow-md)',
        }}
      >
        <div
          className="flex items-start justify-between gap-3 border-b px-6 py-5"
          style={{ borderColor: 'var(--border-default)' }}
        >
          <div>
            <h2
              id="withdraw-drawer-title"
              className="text-base font-semibold"
              style={{ color: 'var(--text-primary)' }}
            >
              Withdraw Vault Balances
            </h2>
            <p
              className="mt-1 text-xs leading-relaxed"
              style={{ color: 'var(--text-secondary)' }}
            >
              This vault uses pull-over-push payments: approved payouts, refunds, and dispute splits wait safely here until you claim them.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close withdraw drawer"
            className="rounded-md p-1.5 transition-colors hover:bg-[var(--bg-subtle)]"
            style={{ color: 'var(--text-muted)' }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {!account ? (
            <div
              className="rounded-xl border border-dashed p-6 text-center"
              style={{ borderColor: 'var(--border-strong)' }}
            >
              <Wallet className="mx-auto h-6 w-6" style={{ color: 'var(--text-muted)' }} />
              <p className="mt-2 text-sm font-medium" style={{ color: 'var(--text-primary)' }}>
                Connect your wallet to check balances
              </p>
              <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                We automatically check native ETH and every ERC-20 token used in existing escrows.
              </p>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenConnect();
                }}
                className="btn-primary mt-4 rounded-lg px-4 py-2 text-sm font-semibold"
              >
                Connect Wallet
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {isLoading ? (
                <div className="flex items-center gap-2 py-6 text-sm" style={{ color: 'var(--text-secondary)' }}>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Checking claimable balances on Base Sepolia…
                </div>
              ) : (
                <div
                  className="divide-y rounded-xl border"
                  style={{ borderColor: 'var(--border-default)' }}
                >
                  {fallbackVisible.map((item) => {
                    const busy =
                      isPending &&
                      withdrawingToken?.toLowerCase() === item.token.address.toLowerCase();
                    return (
                      <div
                        key={item.token.address}
                        className="flex items-center justify-between gap-3 p-4"
                        style={{ borderColor: 'var(--border-default)' }}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span
                              className="text-sm font-semibold"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {item.token.symbol}
                            </span>
                            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                              {item.token.name}
                            </span>
                          </div>
                          <TokenAmount
                            amount={item.amount}
                            decimals={item.token.decimals}
                            symbol={item.token.symbol}
                            className="mt-0.5 block text-sm"
                          />
                        </div>
                        <button
                          type="button"
                          disabled={item.amount === 0n || isPending}
                          onClick={() => void handleWithdraw(item)}
                          className="btn-primary inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold"
                        >
                          {busy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <ArrowDownToLine className="h-3.5 w-3.5" />
                          )}
                          {busy
                            ? 'Withdrawing…'
                            : item.amount > 0n && isWrongChain
                              ? 'Switch & Withdraw'
                              : 'Withdraw'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {!isLoading && nonZero.length === 0 ? (
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  No funds are waiting to be withdrawn right now. Once a milestone is approved, timed out, refunded, or resolved in your favor, it will appear here immediately.
                </p>
              ) : null}

              <form
                onSubmit={(e) => void handleCheckToken(e)}
                className="border-t pt-5"
                style={{ borderColor: 'var(--border-default)' }}
              >
                <label
                  htmlFor="withdraw-custom-token"
                  className="block text-xs font-semibold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Check another ERC-20 token
                </label>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Paste any token address on Base Sepolia to check if you have a claimable balance.
                </p>
                <div className="mt-2.5 flex gap-2">
                  <input
                    id="withdraw-custom-token"
                    name="customToken"
                    type="text"
                    value={tokenInput}
                    onChange={(e) => {
                      checkVersionRef.current += 1;
                      setCheckingToken(false);
                      setTokenInput(e.target.value);
                      if (inputError) setInputError(null);
                    }}
                    placeholder="0x..."
                    className="field-input font-mono text-xs"
                  />
                  <button
                    type="submit"
                    disabled={checkingToken}
                    className="btn-secondary inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium"
                  >
                    {checkingToken ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                    {checkingToken ? 'Checking…' : 'Check'}
                  </button>
                </div>
                {inputError ? (
                  <p className="mt-1.5 text-xs" style={{ color: 'var(--status-disputed-fg)' }}>
                    {inputError}
                  </p>
                ) : null}
              </form>
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
