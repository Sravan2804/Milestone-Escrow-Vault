import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { WagmiProvider } from 'wagmi';
import { AddressChip } from '../components/shared/AddressChip';
import { ConfirmDialog } from '../components/shared/ConfirmDialog';
import { EscrowStatusBadge, MilestoneStatusBadge } from '../components/shared/StatusBadge';
import { ToastProvider } from '../components/shared/ToastProvider';
import { WithdrawDrawer } from '../components/wallet/WithdrawDrawer';
import { NATIVE_ETH_ADDRESS } from '../contracts/config';
import { EscrowStatus, MilestoneStatus } from '../contracts/types';
import { wagmiConfig } from '../lib/wagmi';

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={qc}>
        <ToastProvider>{ui}</ToastProvider>
      </QueryClientProvider>
    </WagmiProvider>,
  );
}

describe('shared components', () => {
  it('renders Escrow and Milestone status badges including enriched Resolved labels', () => {
    render(
      <div>
        <EscrowStatusBadge status={EscrowStatus.Funded} />
        <MilestoneStatusBadge
          status={MilestoneStatus.Resolved}
          outcome={{ kind: 'refunded', providerAmount: 0n, clientAmount: 10n }}
        />
        <MilestoneStatusBadge
          status={MilestoneStatus.Resolved}
          outcome={{ kind: 'stale_dispute', providerAmount: 5n, clientAmount: 5n }}
        />
      </div>,
    );
    expect(screen.getByText('Funded')).toBeInTheDocument();
    expect(screen.getByText('Resolved · Refunded')).toBeInTheDocument();
    expect(screen.getByText('Resolved · Stale Fallback')).toBeInTheDocument();
  });

  it('renders AddressChip with truncated mono text, You badge, and Blockscout link', () => {
    render(
      <AddressChip
        address="0x401eff4ccaa06618c159004fb12daad9e4aed1c5"
        isYou
      />,
    );
    expect(screen.getByText('0x401e...d1c5')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(
      screen.getByRole('link', { name: /View 0x401eff/i }),
    ).toHaveAttribute(
      'href',
      'https://base-sepolia.blockscout.com/address/0x401eff4ccaa06618c159004fb12daad9e4aed1c5',
    );
  });

  it('closes ConfirmDialog when pressing Escape', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(
      <ConfirmDialog
        open
        title="Raise dispute?"
        confirmLabel="Confirm dispute"
        onConfirm={vi.fn()}
        onClose={onClose}
      />,
    );
    await user.keyboard('{Escape}');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('renders WithdrawDrawer empty wallet prompt and populated claimable list', () => {
    const { rerender } = renderWithProviders(
      <WithdrawDrawer
        open
        onClose={vi.fn()}
        isWrongChain={false}
        onSwitchChain={vi.fn()}
        onOpenConnect={vi.fn()}
        items={[]}
        isLoading={false}
        customTokens={[]}
        onAddCustomToken={vi.fn()}
      />,
    );
    expect(screen.getByText(/Connect your wallet to check balances/i)).toBeInTheDocument();

    rerender(
      <WagmiProvider config={wagmiConfig}>
        <QueryClientProvider client={new QueryClient()}>
          <ToastProvider>
            <WithdrawDrawer
              open
              onClose={vi.fn()}
              account="0x1111111111111111111111111111111111111111"
              isWrongChain={false}
              onSwitchChain={vi.fn()}
              onOpenConnect={vi.fn()}
              items={[
                {
                  token: {
                    address: NATIVE_ETH_ADDRESS,
                    symbol: 'ETH',
                    name: 'Ether',
                    decimals: 18,
                    isNative: true,
                  },
                  amount: 500_000_000_000_000_000n,
                },
              ]}
              isLoading={false}
              customTokens={[]}
              onAddCustomToken={vi.fn()}
            />
          </ToastProvider>
        </QueryClientProvider>
      </WagmiProvider>,
    );
    expect(screen.getByText('0.5')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Withdraw' })).toBeEnabled();
  });

  it('WithdrawDrawer keeps manually checked zero-balance custom tokens visible', () => {
    const customAddr = '0x036CbD53842c5426634e7929541eC2318f3dCF7e' as const;
    renderWithProviders(
      <WithdrawDrawer
        open
        onClose={vi.fn()}
        account="0x1111111111111111111111111111111111111111"
        isWrongChain={false}
        onSwitchChain={vi.fn()}
        onOpenConnect={vi.fn()}
        items={[
          {
            token: {
              address: NATIVE_ETH_ADDRESS,
              symbol: 'ETH',
              name: 'Ether',
              decimals: 18,
              isNative: true,
            },
            amount: 0n,
          },
          {
            token: {
              address: customAddr,
              symbol: 'USDC',
              name: 'USD Coin',
              decimals: 6,
              isNative: false,
            },
            amount: 0n,
          },
        ]}
        isLoading={false}
        customTokens={[customAddr]}
        onAddCustomToken={vi.fn()}
      />,
    );
    expect(screen.getAllByText('USDC').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('USD Coin')).toBeInTheDocument();
  });
});
