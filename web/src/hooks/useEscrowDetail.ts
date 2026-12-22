import { useQuery } from '@tanstack/react-query';
import { decodeEventLog, encodeAbiParameters, type Hex } from 'viem';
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
  eventsLoading: boolean;
}

interface EscrowEventsData {
  resolvedOutcomes: Record<number, ResolvedOutcome>;
  events: EscrowEventEntry[];
  eventsUnavailable: boolean;
}

const LOG_CHUNK_SIZE = 45_000n;
const LOG_BATCH_CONCURRENCY = 8;

type RawLog = {
  data: Hex;
  topics: readonly Hex[];
  transactionHash?: Hex | null;
  logIndex?: Hex | null;
  blockNumber?: Hex | null;
};

function createConcurrencyLimiter(maxConcurrent: number) {
  let active = 0;
  const queue: Array<() => void> = [];

  const acquire = () =>
    new Promise<void>((resolve) => {
      if (active < maxConcurrent) {
        active += 1;
        resolve();
      } else {
        queue.push(() => {
          active += 1;
          resolve();
        });
      }
    });

  const release = () => {
    active -= 1;
    const next = queue.shift();
    if (next) next();
  };

  return async function withLimit<T>(fn: () => Promise<T>): Promise<T> {
    await acquire();
    try {
      return await fn();
    } finally {
      release();
    }
  };
}

async function fetchLogsChunk(
  publicClient: NonNullable<ReturnType<typeof usePublicClient>>,
  fromBlock: bigint,
  toBlock: bigint,
  escrowTopic: Hex,
  withLimit: <T>(fn: () => Promise<T>) => Promise<T>,
): Promise<RawLog[]> {
  try {
    return await withLimit(
      () =>
        publicClient.request({
          method: 'eth_getLogs',
          params: [
            {
              address: VAULT_CONFIG.contractAddress,
              fromBlock: `0x${fromBlock.toString(16)}`,
              toBlock: `0x${toBlock.toString(16)}`,
              topics: [null, escrowTopic],
            },
          ],
        }) as Promise<RawLog[]>,
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
    const isRangeLimit =
      msg.includes('block range') || msg.includes('too many') || msg.includes('-32701');
    if (isRangeLimit && toBlock > fromBlock) {
      const mid = fromBlock + (toBlock - fromBlock) / 2n;
      const [left, right] = await Promise.all([
        fetchLogsChunk(publicClient, fromBlock, mid, escrowTopic, withLimit),
        fetchLogsChunk(publicClient, mid + 1n, toBlock, escrowTopic, withLimit),
      ]);
      return [...left, ...right];
    }
    throw err;
  }
}

export async function fetchEscrowLogs(
  publicClient: NonNullable<ReturnType<typeof usePublicClient>>,
  fromBlock: bigint,
  toBlock: bigint,
  escrowTopic: Hex,
): Promise<RawLog[]> {
  if (toBlock < fromBlock) return [];
  const withLimit = createConcurrencyLimiter(LOG_BATCH_CONCURRENCY);
  const ranges: Array<[bigint, bigint]> = [];
  for (let start = fromBlock; start <= toBlock; start += LOG_CHUNK_SIZE) {
    const end = start + LOG_CHUNK_SIZE - 1n < toBlock ? start + LOG_CHUNK_SIZE - 1n : toBlock;
    ranges.push([start, end]);
  }

  const results = await Promise.all(
    ranges.map(([start, end]) => fetchLogsChunk(publicClient, start, end, escrowTopic, withLimit)),
  );
  return results.flat();
}

export function useEscrowDetail(escrowId: bigint | null) {
  const publicClient = usePublicClient({ chainId: VAULT_CONFIG.chainId });

  const coreQuery = useQuery<{
    escrow: EscrowRecord;
    milestones: MilestoneRecord[];
    tokenMeta: TokenMeta;
  } | null>({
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

      return { escrow, milestones, tokenMeta };
    },
  });

  const tokenMetaForEvents = coreQuery.data?.tokenMeta;

  // Non-blocking best-effort event log query so core escrow state renders immediately
  // even when public RPCs throttle or cap getLogs block ranges.
  const eventsQuery = useQuery<EscrowEventsData>({
    queryKey: [
      'escrow-events',
      escrowId?.toString() ?? 'invalid',
      tokenMetaForEvents?.address ?? '',
    ],
    enabled: Boolean(
      publicClient && escrowId !== null && escrowId >= 0n && tokenMetaForEvents,
    ),
    staleTime: 30_000,
    retry: 1,
    queryFn: async () => {
      if (!publicClient || escrowId === null || !tokenMetaForEvents) {
        return { resolvedOutcomes: {}, events: [], eventsUnavailable: false };
      }

      const resolvedOutcomes: Record<number, ResolvedOutcome> = {};
      const events: EscrowEventEntry[] = [];
      const escrowTopic = encodeAbiParameters([{ type: 'uint256' }], [escrowId]);

      try {
        const latestBlock = await publicClient.getBlockNumber();
        // Topic-filter on indexed escrowId (topic1 across all escrow events), chunked for public RPC limits
        const logs = await fetchEscrowLogs(
          publicClient,
          VAULT_CONFIG.deployBlock,
          latestBlock,
          escrowTopic,
        );

        const fmt = (val: bigint) =>
          `${formatTokenAmount(val, tokenMetaForEvents.decimals, 6)} ${tokenMetaForEvents.symbol}`;

        for (const log of logs) {
          try {
            const decoded = decodeEventLog({
              abi: milestoneEscrowVaultAbi,
              data: log.data,
              topics: log.topics as [Hex, ...Hex[]],
            });
            const args = decoded.args as Record<string, unknown>;
            if (args.escrowId !== escrowId) continue;

            const txHash = (log.transactionHash ?? '0x') as Hex;
            const logIndex = log.logIndex ? Number(BigInt(log.logIndex)) : 0;
            const blockNumber = log.blockNumber ? BigInt(log.blockNumber) : 0n;
            const id = `${txHash}-${logIndex}`;

            switch (decoded.eventName) {
              case 'EscrowCreated':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: 'Escrow created',
                  detail: `Proposed by ${truncateAddress(String(args.client))} for ${fmt(args.totalAmount as bigint)}`,
                  blockNumber,
                  txHash,
                  logIndex,
                });
                break;
              case 'EscrowAccepted':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: 'Terms accepted',
                  detail: `Provider ${truncateAddress(String(args.provider))} accepted terms`,
                  blockNumber,
                  txHash,
                  logIndex,
                });
                break;
              case 'EscrowCancelled':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: 'Escrow cancelled',
                  detail: `Cancelled by client ${truncateAddress(String(args.client))}`,
                  blockNumber,
                  txHash,
                  logIndex,
                });
                break;
              case 'EscrowFunded':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: 'Escrow funded',
                  detail: `${fmt(args.amount as bigint)} locked in vault`,
                  blockNumber,
                  txHash,
                  logIndex,
                });
                break;
              case 'MilestoneSubmitted':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: `Milestone #${Number(args.milestoneId) + 1} submitted`,
                  detail: `Deliverable hash ${truncateAddress(String(args.deliverableHash), 10, 6)}`,
                  blockNumber,
                  txHash,
                  logIndex,
                });
                break;
              case 'MilestoneApproved':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: `Milestone #${Number(args.milestoneId) + 1} approved`,
                  detail: `${fmt(args.amount as bigint)} credited to provider`,
                  blockNumber,
                  txHash,
                  logIndex,
                });
                break;
              case 'MilestoneTimedOut':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: `Milestone #${Number(args.milestoneId) + 1} claimed after review timeout`,
                  detail: `${fmt(args.amount as bigint)} credited to provider`,
                  blockNumber,
                  txHash,
                  logIndex,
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
                  blockNumber,
                  txHash,
                  logIndex,
                });
                break;
              }
              case 'DisputeRaised':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: `Milestone #${Number(args.milestoneId) + 1} disputed`,
                  detail: `Raised by ${truncateAddress(String(args.raisedBy))}`,
                  blockNumber,
                  txHash,
                  logIndex,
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
                  blockNumber,
                  txHash,
                  logIndex,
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
                  blockNumber,
                  txHash,
                  logIndex,
                });
                break;
              }
              case 'EscrowCompleted':
                events.push({
                  id,
                  eventName: decoded.eventName,
                  label: 'Escrow completed',
                  detail: 'All milestones settled',
                  blockNumber,
                  txHash,
                  logIndex,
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

        return { resolvedOutcomes, events, eventsUnavailable: false };
      } catch {
        return { resolvedOutcomes: {}, events: [], eventsUnavailable: true };
      }
    },
  });

  const data: EscrowDetailData | null | undefined =
    coreQuery.data === undefined
      ? undefined
      : coreQuery.data === null
        ? null
        : {
            ...coreQuery.data,
            resolvedOutcomes: eventsQuery.data?.resolvedOutcomes ?? {},
            events: eventsQuery.data?.events ?? [],
            eventsUnavailable: eventsQuery.data?.eventsUnavailable ?? false,
            eventsLoading: eventsQuery.isLoading,
          };

  return {
    data,
    isLoading: coreQuery.isLoading,
    isError: coreQuery.isError,
    isFetching: coreQuery.isFetching || eventsQuery.isFetching,
    refetch: async () => {
      await coreQuery.refetch();
      await eventsQuery.refetch();
    },
  };
}
