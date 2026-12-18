import { useQuery } from '@tanstack/react-query';
import { decodeEventLog, type Hex } from 'viem';
import { usePublicClient } from 'wagmi';
import { VAULT_CONFIG } from '../contracts/config';
import { milestoneEscrowVaultAbi } from '../contracts/milestoneEscrowVaultAbi';
import type {
  EscrowEventEntry,
  EscrowRecord,
  EscrowStatusValue,
  MilestoneRecord,
  MilestoneStatusValue,
  ResolvedOutcome,
  TokenMeta,
} from '../contracts/types';
import { formatTokenAmount, truncateAddress } from '../lib/format';
import { fetchTokenMetaMap } from './useVaultOverview';

export interface EscrowDetailData {
  escrow: EscrowRecord;
  milestones: MilestoneRecord[];
  tokenMeta: TokenMeta;
  resolvedOutcomes: Record<number, ResolvedOutcome>;
  events: EscrowEventEntry[];
  eventsUnavailable: boolean;
}

export function useEscrowDetail(escrowId: bigint | null) {
  const publicClient = usePublicClient({ chainId: VAULT_CONFIG.chainId });

  return useQuery<EscrowDetailData | null>({
    queryKey: ['escrow-detail', escrowId?.toString() ?? 'invalid'],
    enabled: Boolean(publicClient && escrowId !== null && escrowId >= 0n),
    staleTime: 10_000,
    refetchInterval: 20_000,
    queryFn: async () => {
      if (!publicClient || escrowId === null || escrowId < 0n) return null;

      const nextEscrowId = await publicClient.readContract({
        address: VAULT_CONFIG.contractAddress,
        abi: milestoneEscrowVaultAbi,
        functionName: 'nextEscrowId',
      });

      if (escrowId >= nextEscrowId) {
        return null;
      }

      const [rawEscrow, rawMilestones] = await publicClient.multicall({
        allowFailure: false,
        contracts: [
          {
            address: VAULT_CONFIG.contractAddress,
            abi: milestoneEscrowVaultAbi,
            functionName: 'getEscrow',
            args: [escrowId],
          },
          {
            address: VAULT_CONFIG.contractAddress,
            abi: milestoneEscrowVaultAbi,
            functionName: 'getMilestones',
            args: [escrowId],
          },
        ],
      });

      const escrow: EscrowRecord = {
        id: escrowId,
        client: rawEscrow.client,
        provider: rawEscrow.provider,
        arbiter: rawEscrow.arbiter,
        token: rawEscrow.token,
        reviewWindow: rawEscrow.reviewWindow,
        arbitrationWindow: rawEscrow.arbitrationWindow,
        fundedAt: rawEscrow.fundedAt,
        status: Number(rawEscrow.status) as EscrowStatusValue,
        milestoneCount: Number(rawEscrow.milestoneCount),
        settledCount: Number(rawEscrow.settledCount),
        totalAmount: rawEscrow.totalAmount,
        remainingBalance: rawEscrow.remainingBalance,
      };

      const milestones: MilestoneRecord[] = rawMilestones.map((ms, idx) => ({
        id: idx,
        amount: ms.amount,
        status: Number(ms.status) as MilestoneStatusValue,
        statusChangedAt: ms.statusChangedAt,
        deliveryWindow: ms.deliveryWindow,
        deliverableHash: ms.deliverableHash,
      }));

      const metaMap = await fetchTokenMetaMap(publicClient, [escrow.token]);
      const tokenMeta = metaMap[escrow.token.toLowerCase()];

      // Best-effort event log enrichment for Resolved outcome badges and activity log.
      // Public RPCs sometimes cap log ranges, so failures degrade gracefully.
      const resolvedOutcomes: Record<number, ResolvedOutcome> = {};
      const events: EscrowEventEntry[] = [];
      let eventsUnavailable = false;

      try {
        const latestBlock = await publicClient.getBlockNumber();
        const logs = await publicClient.getLogs({
          address: VAULT_CONFIG.contractAddress,
          fromBlock: VAULT_CONFIG.deployBlock,
          toBlock: latestBlock,
        });

        for (const log of logs) {
          try {
            const decoded = decodeEventLog({
              abi: milestoneEscrowVaultAbi,
              data: log.data,
              topics: log.topics,
            });
            const args = decoded.args as Record<string, unknown>;
            if (args.escrowId !== escrowId) continue;

            const txHash = (log.transactionHash ?? '0x') as Hex;
            const id = `${txHash}-${log.logIndex}`;
            const fmt = (val: bigint) =>
              `${formatTokenAmount(val, tokenMeta.decimals, 6)} ${tokenMeta.symbol}`;

            switch (decoded.eventName) {
              case 'EscrowCreated':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: 'Escrow created',
                  detail: `Proposed by ${truncateAddress(String(args.client))} for ${fmt(args.totalAmount as bigint)}`,
                  blockNumber: log.blockNumber ?? 0n,
                  txHash,
                  logIndex: log.logIndex ?? 0,
                });
                break;
              case 'EscrowAccepted':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: 'Terms accepted',
                  detail: `Provider ${truncateAddress(String(args.provider))} accepted terms`,
                  blockNumber: log.blockNumber ?? 0n,
                  txHash,
                  logIndex: log.logIndex ?? 0,
                });
                break;
              case 'EscrowCancelled':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: 'Escrow cancelled',
                  detail: `Cancelled by client ${truncateAddress(String(args.client))}`,
                  blockNumber: log.blockNumber ?? 0n,
                  txHash,
                  logIndex: log.logIndex ?? 0,
                });
                break;
              case 'EscrowFunded':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: 'Escrow funded',
                  detail: `${fmt(args.amount as bigint)} locked in vault`,
                  blockNumber: log.blockNumber ?? 0n,
                  txHash,
                  logIndex: log.logIndex ?? 0,
                });
                break;
              case 'MilestoneSubmitted':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: `Milestone #${Number(args.milestoneId) + 1} submitted`,
                  detail: `Deliverable hash ${truncateAddress(String(args.deliverableHash), 10, 6)}`,
                  blockNumber: log.blockNumber ?? 0n,
                  txHash,
                  logIndex: log.logIndex ?? 0,
                });
                break;
              case 'MilestoneApproved':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: `Milestone #${Number(args.milestoneId) + 1} approved`,
                  detail: `${fmt(args.amount as bigint)} credited to provider`,
                  blockNumber: log.blockNumber ?? 0n,
                  txHash,
                  logIndex: log.logIndex ?? 0,
                });
                break;
              case 'MilestoneTimedOut':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: `Milestone #${Number(args.milestoneId) + 1} claimed after review timeout`,
                  detail: `${fmt(args.amount as bigint)} credited to provider`,
                  blockNumber: log.blockNumber ?? 0n,
                  txHash,
                  logIndex: log.logIndex ?? 0,
                });
                break;
              case 'MilestoneExpiredRefunded': {
                const mIdx = Number(args.milestoneId);
                const amt = args.amount as bigint;
                resolvedOutcomes[mIdx] = {
                  kind: 'refunded',
                  providerAmount: 0n,
                  clientAmount: amt,
                  txHash,
                };
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: `Milestone #${mIdx + 1} refunded (expired)`,
                  detail: `${fmt(amt)} credited to client`,
                  blockNumber: log.blockNumber ?? 0n,
                  txHash,
                  logIndex: log.logIndex ?? 0,
                });
                break;
              }
              case 'DisputeRaised':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: `Milestone #${Number(args.milestoneId) + 1} disputed`,
                  detail: `Raised by ${truncateAddress(String(args.raisedBy))}`,
                  blockNumber: log.blockNumber ?? 0n,
                  txHash,
                  logIndex: log.logIndex ?? 0,
                });
                break;
              case 'DisputeResolved': {
                const mIdx = Number(args.milestoneId);
                const pAmt = args.providerAmount as bigint;
                const cAmt = args.clientAmount as bigint;
                resolvedOutcomes[mIdx] = {
                  kind: 'dispute_resolved',
                  providerAmount: pAmt,
                  clientAmount: cAmt,
                  txHash,
                };
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: `Milestone #${mIdx + 1} dispute resolved`,
                  detail: `Provider ${fmt(pAmt)} · Client ${fmt(cAmt)}`,
                  blockNumber: log.blockNumber ?? 0n,
                  txHash,
                  logIndex: log.logIndex ?? 0,
                });
                break;
              }
              case 'StaleDisputeClaimed': {
                const mIdx = Number(args.milestoneId);
                const pAmt = args.providerAmount as bigint;
                const cAmt = args.clientAmount as bigint;
                resolvedOutcomes[mIdx] = {
                  kind: 'stale_dispute',
                  providerAmount: pAmt,
                  clientAmount: cAmt,
                  txHash,
                };
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: `Milestone #${mIdx + 1} stale dispute settled`,
                  detail: `Provider ${fmt(pAmt)} · Client ${fmt(cAmt)}`,
                  blockNumber: log.blockNumber ?? 0n,
                  txHash,
                  logIndex: log.logIndex ?? 0,
                });
                break;
              }
              case 'EscrowCompleted':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: 'Escrow completed',
                  detail: 'All milestones settled',
                  blockNumber: log.blockNumber ?? 0n,
                  txHash,
                  logIndex: log.logIndex ?? 0,
                });
                break;
              default:
                break;
            }
          } catch {
            // Skip unrelated/undecodable logs.
          }
        }

        events.sort((a, b) => {
          if (a.blockNumber !== b.blockNumber) {
            return a.blockNumber > b.blockNumber ? -1 : 1;
          }
          return b.logIndex - a.logIndex;
        });
      } catch {
        eventsUnavailable = true;
      }

      return {
        escrow,
        milestones,
        tokenMeta,
        resolvedOutcomes,
        events,
        eventsUnavailable,
      };
    },
  });
}
