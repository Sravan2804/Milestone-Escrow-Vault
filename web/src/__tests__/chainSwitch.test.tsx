import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { baseSepolia } from 'viem/chains';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { WagmiProvider } from 'wagmi';
import { ToastProvider } from '../components/shared/ToastProvider';
import { wagmiConfig } from '../lib/wagmi';

const mockUseAccount = vi.fn();
const mockSwitchChainAsync = vi.fn();
const mockSwitchChain = vi.fn();
const mockWriteContractAsync = vi.fn();
const mockWaitForReceipt = vi.fn();

vi.mock('wagmi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('wagmi')>();
  return {
    ...actual,
    useAccount: () => mockUseAccount(),
    useDisconnect: () => ({ disconnect: vi.fn() }),
    useSwitchChain: () => ({
      switchChain: mockSwitchChain,
      switchChainAsync: mockSwitchChainAsync,
      isPending: false,
    }),
    useWriteContract: () => ({ writeContractAsync: mockWriteContractAsync }),
    usePublicClient: () => ({ waitForTransactionReceipt: mockWaitForReceipt }),
  };
});

vi.mock('../hooks/useVaultOverview', () => ({
  useVaultOverview: () => ({ data: { discoveredTokens: [] } }),
}));

vi.mock('../hooks/useClaimableBalances', () => ({
  useClaimableBalances: () => ({
    items: [],
    nonZeroItems: [],
    hasAnyClaimable: false,
    isLoading: false,
    refetch: vi.fn(),
  }),
}));

import { AppShell } from '../components/layout/AppShell';
import { useVaultWrite } from '../hooks/useVaultWrite';

function WriteHarness({ onResult }: { onResult: (res: unknown) => void }) {
  const { executeWrite } = useVaultWrite();
  return (
    <button
      type="button"
      onClick={async () => {
        const res = await executeWrite({
          actionLabel: 'Accept Escrow',
          write: (writeContractAsync) =>
            writeContractAsync({
              address: '0x401eff4ccaa06618c159004fb12daad9e4aed1c5',
              abi: [],
              functionName: 'acceptEscrow',
              chain: baseSepolia,
            }),
        });
        onResult(res);
      }}
    >
      Trigger Write
    </button>
  );
}

describe('Base Sepolia chain enforcement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockUseAccount.mockReturnValue({
      address: '0x1111111111111111111111111111111111111111',
      isConnected: true,
      chainId: 1,
    });
    mockWriteContractAsync.mockResolvedValue(`0x${'ab'.repeat(32)}`);
    mockWaitForReceipt.mockResolvedValue({ status: 'success', logs: [] });
  });

  it('configures wagmi with viem/chains baseSepolia and publicnode RPC', () => {
    expect(wagmiConfig.chains).toEqual([baseSepolia]);
    expect(wagmiConfig.chains[0].id).toBe(84532);
    const transportConfig = wagmiConfig.getClient({ chainId: baseSepolia.id }).transport;
    expect(transportConfig.url).toBe('https://base-sepolia-rpc.publicnode.com');
  });

  it('auto-switches chain via switchChainAsync before executing write when wallet is on wrong chain', async () => {
    mockSwitchChainAsync.mockResolvedValueOnce(baseSepolia);
    const onResult = vi.fn();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <WriteHarness onResult={onResult} />
        </ToastProvider>
      </QueryClientProvider>,
    );

    await act(async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Trigger Write' }));
    });

    expect(mockSwitchChainAsync).toHaveBeenCalledWith({ chainId: baseSepolia.id });
    expect(mockWriteContractAsync).toHaveBeenCalledWith(
      expect.objectContaining({ chain: baseSepolia }),
    );
    expect(onResult).toHaveBeenCalledWith(expect.objectContaining({ hash: `0x${'ab'.repeat(32)}` }));
  });

  it('surfaces a clear toast and aborts write if user rejects chain switch', async () => {
    mockSwitchChainAsync.mockRejectedValueOnce({ code: 4001, message: 'User rejected the request.' });
    const onResult = vi.fn();
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <WriteHarness onResult={onResult} />
        </ToastProvider>
      </QueryClientProvider>,
    );

    await act(async () => {
      await userEvent.click(screen.getByRole('button', { name: 'Trigger Write' }));
    });

    expect(mockSwitchChainAsync).toHaveBeenCalledWith({ chainId: baseSepolia.id });
    expect(mockWriteContractAsync).not.toHaveBeenCalled();
    expect(screen.getByText('Network switch cancelled')).toBeInTheDocument();
    expect(onResult).toHaveBeenCalledWith(null);
  });

  it('navbar Switch to Base Sepolia button calls switchChain({ chainId: baseSepolia.id }) when connected to wrong chain', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });

    render(
      <MemoryRouter>
        <WagmiProvider config={wagmiConfig}>
          <QueryClientProvider client={qc}>
            <ToastProvider>
              <AppShell>
                <div>content</div>
              </AppShell>
            </ToastProvider>
          </QueryClientProvider>
        </WagmiProvider>
      </MemoryRouter>,
    );

    const buttons = screen.getAllByRole('button', { name: /Switch to Base Sepolia/i });
    expect(buttons.length).toBeGreaterThanOrEqual(1);
    await userEvent.click(buttons[0]);
    expect(mockSwitchChain).toHaveBeenCalledWith({ chainId: baseSepolia.id });
  });
});
