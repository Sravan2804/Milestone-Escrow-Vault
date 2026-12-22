import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import type { Hex, TransactionReceipt } from 'viem';
import { baseSepolia } from 'viem/chains';
import { useAccount, usePublicClient, useSwitchChain, useWriteContract } from 'wagmi';
import { useToast } from '../components/shared/ToastProvider';
import { VAULT_CONFIG } from '../contracts/config';
import { decodeVaultError } from '../contracts/errors';

export interface ExecuteWriteOptions {
  actionLabel: string;
  successTitle?: string;
  successMessage?: string;
  invalidateKeys?: Array<readonly unknown[]>;
  write: (
    writeContractAsync: ReturnType<typeof useWriteContract>['writeContractAsync'],
  ) => Promise<Hex>;
}

export function useVaultWrite() {
  const { chainId } = useAccount();
  const { switchChainAsync } = useSwitchChain();
  const { writeContractAsync } = useWriteContract();
  const publicClient = usePublicClient({ chainId: VAULT_CONFIG.chainId });
  const queryClient = useQueryClient();
  const { pushToast, updateToast } = useToast();
  const [isPending, setIsPending] = useState(false);

  const executeWrite = useCallback(
    async (
      options: ExecuteWriteOptions,
    ): Promise<{ hash: Hex; receipt: TransactionReceipt } | null> => {
      if (!publicClient) {
        pushToast({
          tone: 'error',
          title: 'RPC unavailable',
          message: 'Base Sepolia connection is not ready yet. Please try again.',
        });
        return null;
      }

      setIsPending(true);
      if (chainId !== baseSepolia.id) {
        try {
          await switchChainAsync({ chainId: baseSepolia.id });
        } catch (switchErr) {
          const decoded = decodeVaultError(switchErr);
          pushToast({
            tone: decoded.isUserRejected ? 'warning' : 'error',
            title: decoded.isUserRejected ? 'Network switch cancelled' : 'Network switch failed',
            message: decoded.isUserRejected
              ? 'Please switch your wallet to Base Sepolia (chain ID 84532) to continue.'
              : decoded.message,
          });
          setIsPending(false);
          return null;
        }
      }

      const toastId = pushToast({
        tone: 'pending',
        title: 'Confirm in wallet',
        message: `Approve "${options.actionLabel}" in your wallet.`,
      });

      try {
        const hash = await options.write(writeContractAsync);
        updateToast(toastId, {
          tone: 'pending',
          title: 'Pending on Base Sepolia',
          message: `${options.actionLabel} submitted. Waiting for confirmation…`,
          txHash: hash,
        });

        const receipt = await publicClient.waitForTransactionReceipt({ hash });

        if (receipt.status === 'reverted') {
          updateToast(toastId, {
            tone: 'error',
            title: 'Transaction reverted',
            message: `${options.actionLabel} reverted on-chain. Refresh and check current state.`,
            txHash: hash,
          });
          return null;
        }

        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['vault-overview'] }),
          queryClient.invalidateQueries({ queryKey: ['escrow-detail'] }),
          queryClient.invalidateQueries({ queryKey: ['claimable-balances'] }),
          queryClient.invalidateQueries({ queryKey: ['token-metadata'] }),
          ...(options.invalidateKeys ?? []).map((queryKey) =>
            queryClient.invalidateQueries({ queryKey }),
          ),
        ]);

        updateToast(toastId, {
          tone: 'success',
          title: options.successTitle ?? `${options.actionLabel} confirmed`,
          message: options.successMessage ?? 'On-chain state has been updated.',
          txHash: hash,
        });

        return { hash, receipt };
      } catch (err) {
        const decoded = decodeVaultError(err);
        updateToast(toastId, {
          tone: decoded.isUserRejected ? 'warning' : 'error',
          title: decoded.title,
          message: decoded.message,
        });
        return null;
      } finally {
        setIsPending(false);
      }
    },
    [chainId, publicClient, pushToast, queryClient, switchChainAsync, updateToast, writeContractAsync],
  );

  return { executeWrite, isPending };
}
