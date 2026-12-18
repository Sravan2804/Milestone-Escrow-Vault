import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createConfig, http, WagmiProvider } from 'wagmi';
import { baseSepolia } from 'wagmi/chains';
import { injected } from 'wagmi/connectors';
import { MilestoneCard } from '../components/escrow/MilestoneCard';
import { ConnectWalletModal } from '../components/wallet/ConnectWalletModal';
import { NATIVE_ETH_ADDRESS, ZERO_BYTES32 } from '../contracts/config';
import { EscrowStatus, MilestoneStatus } from '../contracts/types';

describe('review fixes regressions', () => {
  it('keeps timeout action disabled when local chainNow passed deadline but confirmed block has not', () => {
    const escrow = {
      id: 0n,
      client: '0x1111111111111111111111111111111111111111' as const,
      provider: '0x2222222222222222222222222222222222222222' as const,
      arbiter: '0x3333333333333333333333333333333333333333' as const,
      token: NATIVE_ETH_ADDRESS,
      reviewWindow: 86400n,
      arbitrationWindow: 259200n,
      fundedAt: 1000n,
      status: EscrowStatus.Funded,
      milestoneCount: 1,
      settledCount: 0,
      totalAmount: 1000n,
      remainingBalance: 1000n,
    };
    const milestone = {
      id: 0,
      amount: 1000n,
      status: MilestoneStatus.Pending,
      statusChangedAt: 0n,
      deliveryWindow: 500n, // deadline = 1500
      deliverableHash: ZERO_BYTES32,
    };
    const tokenMeta = {
      address: NATIVE_ETH_ADDRESS,
      symbol: 'ETH',
      name: 'Ether',
      decimals: 18,
      isNative: true,
    };

    const { rerender } = render(
      <MilestoneCard
        escrow={escrow}
        milestone={milestone}
        tokenMeta={tokenMeta}
        role="client"
        chainNow={1505n}
        confirmedBlockTimestamp={1499n}
        onAction={vi.fn()}
        onDeadlineReached={vi.fn()}
      />,
    );

    const pendingBtn = screen.getByRole('button', { name: 'Confirming deadline…' });
    expect(pendingBtn).toBeDisabled();
    expect(screen.getByText(/waiting for a fresh Base Sepolia block/i)).toBeInTheDocument();

    rerender(
      <MilestoneCard
        escrow={escrow}
        milestone={milestone}
        tokenMeta={tokenMeta}
        role="client"
        chainNow={1505n}
        confirmedBlockTimestamp={1500n}
        onAction={vi.fn()}
        onDeadlineReached={vi.fn()}
      />,
    );

    expect(
      screen.getByRole('button', { name: 'Refund Expired Milestone' }),
    ).toBeEnabled();
  });

  it('enables EIP-6963 announced wallets even when window.ethereum is absent', async () => {
    const win = window as unknown as { ethereum?: unknown };
    const prevEthereum = win.ethereum;
    delete win.ethereum;

    const mockProvider = {
      request: vi.fn(),
      on: vi.fn(),
      removeListener: vi.fn(),
    };
    const detail = {
      info: {
        uuid: 'test-uuid-rabby',
        name: 'Rabby Wallet',
        icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"></svg>',
        rdns: 'io.rabby',
      },
      provider: mockProvider,
    };
    const onRequestProvider = () => {
      window.dispatchEvent(new CustomEvent('eip6963:announceProvider', { detail }));
    };
    window.addEventListener('eip6963:requestProvider', onRequestProvider);

    try {
      const config = createConfig({
        chains: [baseSepolia],
        connectors: [injected()],
        transports: { [baseSepolia.id]: http('https://sepolia.base.org') },
        ssr: false,
      });
      const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

      render(
        <WagmiProvider config={config}>
          <QueryClientProvider client={qc}>
            <ConnectWalletModal open onClose={vi.fn()} />
          </QueryClientProvider>
        </WagmiProvider>,
      );

      const rabbyButton = await screen.findByRole('button', { name: /Rabby Wallet/i });
      expect(rabbyButton).toBeEnabled();
      expect(
        screen.queryByText(/No browser wallet extension was detected/i),
      ).not.toBeInTheDocument();
    } finally {
      window.removeEventListener('eip6963:requestProvider', onRequestProvider);
      if (prevEthereum !== undefined) {
        win.ethereum = prevEthereum;
      }
    }
  });
});
