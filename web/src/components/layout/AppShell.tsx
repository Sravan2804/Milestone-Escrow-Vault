import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Address } from 'viem';
import { baseSepolia } from 'viem/chains';
import { useAccount, useDisconnect, useSwitchChain } from 'wagmi';
import { formatSwitchChainError } from '../../contracts/errors';
import type { ClaimableTokenItem } from '../../contracts/types';
import { useClaimableBalances } from '../../hooks/useClaimableBalances';
import { useVaultOverview } from '../../hooks/useVaultOverview';
import { useTheme } from '../../lib/theme';
import { useToast } from '../shared/ToastProvider';
import { ConnectWalletModal } from '../wallet/ConnectWalletModal';
import { WithdrawDrawer } from '../wallet/WithdrawDrawer';
import { Footer } from './Footer';
import { Navbar } from './Navbar';
import { NetworkBanner } from './NetworkBanner';

interface AppShellContextValue {
  openConnect: () => void;
  openWithdraw: () => void;
  switchToBaseSepolia: () => void;
  isWrongChain: boolean;
  claimableItems: ClaimableTokenItem[];
  nonZeroClaimable: ClaimableTokenItem[];
  hasAnyClaimable: boolean;
}

const AppShellContext = createContext<AppShellContextValue | null>(null);

export function useAppShell(): AppShellContextValue {
  const ctx = useContext(AppShellContext);
  if (!ctx) throw new Error('useAppShell must be used inside AppShell');
  return ctx;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { address, isConnected, chainId } = useAccount();
  const { disconnect } = useDisconnect();
  const { pushToast } = useToast();
  const { switchChain, isPending: isSwitching } = useSwitchChain({
    mutation: {
      onError: (err) => pushToast(formatSwitchChainError(err)),
    },
  });
  const { theme, toggleTheme } = useTheme();
  const { data: overview } = useVaultOverview();

  const [connectOpen, setConnectOpen] = useState(false);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [customTokens, setCustomTokens] = useState<Address[]>([]);

  const closeConnect = useCallback(() => setConnectOpen(false), []);
  const closeWithdraw = useCallback(() => setWithdrawOpen(false), []);

  const isWrongChain = isConnected && chainId !== baseSepolia.id;

  const knownTokenAddresses = useMemo(() => {
    const discovered = (overview?.discoveredTokens ?? []).map((t) => t.address);
    return [...discovered, ...customTokens];
  }, [overview?.discoveredTokens, customTokens]);

  const claimable = useClaimableBalances(address, knownTokenAddresses);

  const switchToBaseSepolia = useCallback(() => {
    if (isConnected && chainId !== baseSepolia.id) {
      switchChain({ chainId: baseSepolia.id });
    }
  }, [chainId, isConnected, switchChain]);

  const contextValue = useMemo<AppShellContextValue>(
    () => ({
      openConnect: () => setConnectOpen(true),
      openWithdraw: () => setWithdrawOpen(true),
      switchToBaseSepolia,
      isWrongChain,
      claimableItems: claimable.items,
      nonZeroClaimable: claimable.nonZeroItems,
      hasAnyClaimable: claimable.hasAnyClaimable,
    }),
    [
      claimable.hasAnyClaimable,
      claimable.items,
      claimable.nonZeroItems,
      isWrongChain,
      switchToBaseSepolia,
    ],
  );

  return (
    <AppShellContext.Provider value={contextValue}>
      <div className="flex min-h-screen flex-col">
        <Navbar
          address={address}
          isWrongChain={isWrongChain}
          onSwitchChain={switchToBaseSepolia}
          onOpenConnect={() => setConnectOpen(true)}
          onDisconnect={() => disconnect()}
          onOpenWithdraw={() => setWithdrawOpen(true)}
          nonZeroClaimable={claimable.nonZeroItems}
          theme={theme}
          onToggleTheme={toggleTheme}
        />
        <NetworkBanner
          isWrongChain={isWrongChain}
          onSwitchChain={switchToBaseSepolia}
          isSwitching={isSwitching}
        />
        <main className="flex-1">{children}</main>
        <Footer />

        <ConnectWalletModal open={connectOpen} onClose={closeConnect} />
        <WithdrawDrawer
          open={withdrawOpen}
          onClose={closeWithdraw}
          account={address}
          isWrongChain={isWrongChain}
          onSwitchChain={switchToBaseSepolia}
          onOpenConnect={() => setConnectOpen(true)}
          items={claimable.items}
          isLoading={claimable.isLoading}
          customTokens={customTokens}
          onAddCustomToken={(addr) =>
            setCustomTokens((prev) =>
              prev.some((a) => a.toLowerCase() === addr.toLowerCase()) ? prev : [...prev, addr],
            )
          }
          onWithdrawn={() => void claimable.refetch()}
        />
      </div>
    </AppShellContext.Provider>
  );
}
