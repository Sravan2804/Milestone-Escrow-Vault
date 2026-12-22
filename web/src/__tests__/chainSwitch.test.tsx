import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { baseSepolia } from 'viem/chains';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createConfig, http, WagmiProvider } from 'wagmi';
import { connect as wagmiConnect, writeContract as wagmiWriteContract } from '@wagmi/core';
import { injected } from 'wagmi/connectors';
import { InvitePanel } from '../components/escrow/InvitePanel';
import { ToastProvider } from '../components/shared/ToastProvider';
import { ConnectWalletModal } from '../components/wallet/ConnectWalletModal';
import { WithdrawDrawer } from '../components/wallet/WithdrawDrawer';
import { NATIVE_ETH_ADDRESS, VAULT_CONFIG } from '../contracts/config';
import { milestoneEscrowVaultAbi } from '../contracts/milestoneEscrowVaultAbi';
import { EscrowStatus } from '../contracts/types';
import { fetchEscrowLogs } from '../hooks/useEscrowDetail';
import { wagmiConfig } from '../lib/wagmi';

const mockUseAccount = vi.fn();
const mockSwitchChainAsync = vi.fn();
const mockSwitchChain = vi.fn();
const mockWriteContractAsync = vi.fn();
const mockWaitForReceipt = vi.fn();
const mockGetCode = vi.fn();
const mockConnect = vi.fn();
const mockUseConnect = vi.fn();

vi.mock('wagmi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('wagmi')>();
  return {
    ...actual,
    useAccount: () => mockUseAccount(),
    useConnect: () => mockUseConnect(),
    useDisconnect: () => ({ disconnect: vi.fn() }),
    useSwitchChain: () => ({
      switchChain: mockSwitchChain,
      switchChainAsync: mockSwitchChainAsync,
      isPending: false,
    }),
    useWriteContract: () => ({ writeContractAsync: mockWriteContractAsync }),
    usePublicClient: () => ({
      waitForTransactionReceipt: mockWaitForReceipt,
      getCode: mockGetCode,
    }),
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
    mockGetCode.mockResolvedValue('0x');
    mockUseConnect.mockReturnValue({
      connectors: [
        {
          uid: 'rabby',
          id: 'io.rabby',
          name: 'Rabby Wallet',
          icon: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"></svg>',
        },
      ],
      connect: mockConnect,
      isPending: false,
      error: null,
      reset: vi.fn(),
    });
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

  it('ConnectWalletModal auto-closes when connected and hides already-connected raw error', () => {
    mockUseAccount.mockReturnValue({
      address: '0x1111111111111111111111111111111111111111',
      isConnected: true,
      chainId: baseSepolia.id,
    });
    mockUseConnect.mockReturnValue({
      connectors: [{ uid: 'rabby', id: 'io.rabby', name: 'Rabby Wallet' }],
      connect: mockConnect,
      isPending: false,
      error: new Error('Connector already connected. Version: @wagmi/core@2.22.1'),
      reset: vi.fn(),
    });

    const onClose = vi.fn();
    render(<ConnectWalletModal open onClose={onClose} />);
    expect(onClose).toHaveBeenCalled();
    expect(screen.queryByText(/Connector already connected/i)).not.toBeInTheDocument();
  });

  it('InvitePanel hides provider accept prompt after escrow is Accepted', () => {
    render(
      <InvitePanel
        escrowId={1n}
        totalFormatted="0.02"
        symbol="ETH"
        status={EscrowStatus.Accepted}
      />,
    );
    expect(screen.queryByText(/Accept Escrow/i)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Copy Provider invite/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copy escrow link/i })).toBeInTheDocument();
  });

  it('WithdrawDrawer rejects EOA addresses and keeps disabled zero-balance label as Withdraw', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onAddCustomToken = vi.fn();
    mockGetCode.mockResolvedValueOnce('0x');

    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <WithdrawDrawer
            open
            onClose={vi.fn()}
            account="0x1111111111111111111111111111111111111111"
            isWrongChain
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
            ]}
            isLoading={false}
            customTokens={[]}
            onAddCustomToken={onAddCustomToken}
          />
        </ToastProvider>
      </QueryClientProvider>,
    );

    const withdrawBtn = screen.getByRole('button', { name: 'Withdraw' });
    expect(withdrawBtn).toBeDisabled();

    await userEvent.type(
      screen.getByLabelText(/Check another ERC-20 token/i),
      '0x1111111111111111111111111111111111111111',
    );
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));

    expect(
      await screen.findByText(/No smart contract found at this address on Base Sepolia/i),
    ).toBeInTheDocument();
    expect(onAddCustomToken).not.toHaveBeenCalled();
  });

  it('WithdrawDrawer ignores stale getCode responses when input changes and remains retryable after failure', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onAddCustomToken = vi.fn();

    let resolveFirst!: (val: string) => void;
    const firstPromise = new Promise<string>((res) => {
      resolveFirst = res;
    });
    mockGetCode
      .mockReturnValueOnce(firstPromise)
      .mockRejectedValueOnce(new Error('rpc down'))
      .mockResolvedValueOnce('0x60806040');

    render(
      <QueryClientProvider client={qc}>
        <ToastProvider>
          <WithdrawDrawer
            open
            onClose={vi.fn()}
            account="0x1111111111111111111111111111111111111111"
            isWrongChain={false}
            onSwitchChain={vi.fn()}
            onOpenConnect={vi.fn()}
            items={[]}
            isLoading={false}
            customTokens={[]}
            onAddCustomToken={onAddCustomToken}
          />
        </ToastProvider>
      </QueryClientProvider>,
    );

    const input = screen.getByLabelText(/Check another ERC-20 token/i);
    await userEvent.type(input, '0x1111111111111111111111111111111111111111');
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));

    // Edit input while first request is still pending (must remain editable)
    expect(input).toBeEnabled();
    await userEvent.clear(input);
    await userEvent.type(input, '0x036CbD53842c5426634e7929541eC2318f3dCF7e');

    // Outdated response for first address resolves -> must be ignored
    await act(async () => {
      resolveFirst('0x60806040');
      await firstPromise;
    });
    expect(onAddCustomToken).not.toHaveBeenCalled();

    // Second check fails with RPC error -> input remains editable & retryable
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(
      await screen.findByText(/Could not verify contract code on Base Sepolia right now/i),
    ).toBeInTheDocument();
    expect(input).toBeEnabled();

    // Retry with unchanged input succeeds
    await userEvent.click(screen.getByRole('button', { name: 'Check' }));
    expect(onAddCustomToken).toHaveBeenCalledWith('0x036CbD53842c5426634e7929541eC2318f3dCF7e');
  });

  it('fetchEscrowLogs obeys LOG_BATCH_CONCURRENCY across initial and recursive split calls without deadlocking', async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    let totalCalls = 0;

    const fakeClient = {
      request: vi.fn(async ({ params }: { params: [{ fromBlock: string; toBlock: string }] }) => {
        totalCalls += 1;
        inFlight += 1;
        maxInFlight = Math.max(maxInFlight, inFlight);
        await new Promise((r) => setTimeout(r, 5));
        try {
          const from = BigInt(params[0].fromBlock);
          const to = BigInt(params[0].toBlock);
          if (to - from > 20_000n) {
            throw new Error('-32701: exceed maximum block range');
          }
          return [
            {
              data: '0x',
              topics: ['0x01'],
              transactionHash: `0x${'11'.repeat(32)}`,
              logIndex: '0x0',
              blockNumber: `0x${from.toString(16)}`,
            },
          ];
        } finally {
          inFlight -= 1;
        }
      }),
    };

    // 10 initial chunks of 45,000 blocks each, every chunk triggers recursive splitting
    const logs = await fetchEscrowLogs(
      fakeClient as unknown as Parameters<typeof fetchEscrowLogs>[0],
      0n,
      449_999n,
      `0x${'00'.repeat(32)}`,
    );

    expect(maxInFlight).toBeLessThanOrEqual(8);
    expect(totalCalls).toBeGreaterThan(10);
    expect(logs.length).toBeGreaterThan(10);
  });

  it('real @wagmi/core writeContract with chainId rejects when injected provider switches to wrong chain after initial check', async () => {
    let activeChainHex = '0x1';
    const sentTxs: unknown[] = [];

    const stubProvider = {
      request: vi.fn(async ({ method, params }: { method: string; params?: unknown[] }) => {
        if (method === 'eth_chainId') return activeChainHex;
        if (method === 'eth_accounts' || method === 'eth_requestAccounts') {
          return ['0x1111111111111111111111111111111111111111'];
        }
        if (method === 'eth_sendTransaction') {
          sentTxs.push(params);
          return `0x${'cc'.repeat(32)}`;
        }
        return null;
      }),
      on: vi.fn(),
      removeListener: vi.fn(),
    };

    const config = createConfig({
      chains: [baseSepolia],
      connectors: [injected({ target: { id: 'stub', name: 'Stub', provider: stubProvider as never } })],
      transports: { [baseSepolia.id]: http('https://base-sepolia-rpc.publicnode.com') },
      ssr: false,
    });

    await wagmiConnect(config, { connector: config.connectors[0] });

    // Even if initial UI check passed, provider is on 0x1 when writeContract runs -> must reject before eth_sendTransaction
    await expect(
      wagmiWriteContract(config, {
        address: VAULT_CONFIG.contractAddress,
        abi: milestoneEscrowVaultAbi,
        functionName: 'acceptEscrow',
        args: [0n],
        chain: baseSepolia,
        chainId: baseSepolia.id,
      }),
    ).rejects.toThrow();
    expect(sentTxs).toHaveLength(0);

    // When provider is on Base Sepolia (0x14a34), write succeeds
    activeChainHex = '0x14a34';
    const hash = await wagmiWriteContract(config, {
      address: VAULT_CONFIG.contractAddress,
      abi: milestoneEscrowVaultAbi,
      functionName: 'acceptEscrow',
      args: [0n],
      chain: baseSepolia,
      chainId: baseSepolia.id,
    });
    expect(hash).toBe(`0x${'cc'.repeat(32)}`);
    expect(sentTxs).toHaveLength(1);
  });
});
