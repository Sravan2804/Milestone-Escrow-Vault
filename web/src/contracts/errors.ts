export interface DecodedErrorInfo {
  title: string;
  message: string;
}

export const KNOWN_CONTRACT_ERRORS: Record<string, DecodedErrorInfo> = {
  ZeroAddress: {
    title: 'Invalid zero address',
    message: 'Provider and arbiter must be real, non-zero wallet addresses.',
  },
  DuplicateRole: {
    title: 'Duplicate role address',
    message:
      'Client, provider, and arbiter must each be a separate wallet address.',
  },
  InvalidTokenContract: {
    title: 'Not a token contract',
    message:
      'The provided ERC-20 address has no deployed contract code on Base Sepolia.',
  },
  InvalidMilestoneCount: {
    title: 'Invalid milestone count',
    message: 'An escrow must include between 1 and 20 milestones.',
  },
  ZeroMilestoneAmount: {
    title: 'Zero milestone amount',
    message: 'Every milestone amount must be greater than zero.',
  },
  InvalidDeliveryWindow: {
    title: 'Invalid delivery window',
    message: 'Delivery windows must be between 1 day and 180 days.',
  },
  InvalidReviewWindow: {
    title: 'Invalid review window',
    message: 'Review window must be between 1 day and 30 days.',
  },
  InvalidArbitrationWindow: {
    title: 'Invalid arbitration window',
    message: 'Arbitration window must be between 3 days and 30 days.',
  },
  EscrowNotFound: {
    title: 'Escrow not found',
    message: 'No escrow exists with that ID on this vault contract.',
  },
  MilestoneNotFound: {
    title: 'Milestone not found',
    message: 'That milestone index does not exist for this escrow.',
  },
  UnauthorizedCaller: {
    title: 'Wrong wallet for this action',
    message:
      'Your connected wallet is not authorized to perform this step. Switch to the matching role wallet.',
  },
  UnauthorizedDisputeCaller: {
    title: 'Not allowed to act on this dispute',
    message:
      'Only the provider can dispute a Pending milestone, only the client can dispute a Submitted milestone, and only client or provider can claim a stale dispute.',
  },
  InvalidEscrowStatus: {
    title: 'Invalid escrow state',
    message:
      'This escrow is not in the required status anymore. Refresh the page to see the latest on-chain state.',
  },
  InvalidEscrowStatusForCancel: {
    title: 'Cannot cancel after funding',
    message:
      'Escrows can only be cancelled while Created or Accepted, before funds are locked.',
  },
  InvalidMilestoneStatus: {
    title: 'Milestone state changed',
    message:
      'This milestone is no longer in the required state. Refresh to view the latest status.',
  },
  InvalidMsgValue: {
    title: 'Exact ETH amount required',
    message:
      'Native ETH funding requires sending the exact total milestone amount.',
  },
  UnexpectedEthValue: {
    title: 'Unexpected ETH sent',
    message: 'Do not attach ETH when funding an ERC-20 token escrow.',
  },
  FeeOnTransferNotSupported: {
    title: 'Token transfer amount mismatch',
    message:
      'The vault balance did not increase by the exact requested amount. Tokens whose transfer delivers a different amount to the vault fail this check to preserve vault solvency.',
  },
  EmptyDeliverableHash: {
    title: 'Empty deliverable hash',
    message: 'Provide a non-zero deliverable link, text, or bytes32 hash.',
  },
  DeadlineNotReached: {
    title: 'Deadline not reached yet',
    message:
      'The waiting period has not finished on-chain yet. Wait for the countdown to reach zero.',
  },
  DeadlinePassed: {
    title: 'Deadline already passed',
    message:
      'The on-chain window for this action has closed. Refresh to see what actions are now unlocked.',
  },
  InvalidResolutionAmount: {
    title: 'Invalid split amount',
    message:
      'The provider share cannot exceed the total milestone amount.',
  },
  NothingToWithdraw: {
    title: 'Nothing to withdraw',
    message: 'Your connected wallet has zero claimable balance for this asset.',
  },
  EthTransferFailed: {
    title: 'ETH transfer failed',
    message:
      'Your wallet rejected the incoming ETH transfer. Check if it is a smart contract wallet without a receive function.',
  },
  ReentrancyGuardReentrantCall: {
    title: 'Blocked reentrant call',
    message: 'The contract prevented a concurrent reentrant execution.',
  },
  SafeCastOverflowedUintDowncast: {
    title: 'Value exceeds contract limits',
    message:
      'One of the numbers (total amount, timestamp, or count) exceeds the contract limit.',
  },
  SafeERC20FailedOperation: {
    title: 'ERC-20 transfer failed',
    message:
      'The token transfer or approval failed. Verify your token balance and allowance.',
  },
};

export interface DecodedVaultError {
  title: string;
  message: string;
  isUserRejected: boolean;
}

function findErrorName(err: unknown, depth = 0): string | null {
  if (!err || typeof err !== 'object' || depth > 5) return null;
  const obj = err as Record<string, unknown>;

  if (typeof obj.errorName === 'string' && obj.errorName in KNOWN_CONTRACT_ERRORS) {
    return obj.errorName;
  }

  if (obj.data && typeof obj.data === 'object') {
    const nested = findErrorName(obj.data, depth + 1);
    if (nested) return nested;
  }

  if (obj.cause) {
    const nested = findErrorName(obj.cause, depth + 1);
    if (nested) return nested;
  }

  const text = [obj.shortMessage, obj.message, obj.details]
    .filter((v): v is string => typeof v === 'string')
    .join(' ');

  for (const name of Object.keys(KNOWN_CONTRACT_ERRORS)) {
    if (text.includes(name)) return name;
  }

  return null;
}

function isRejectionError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const obj = err as Record<string, unknown>;
  if (obj.code === 4001) return true;
  if (obj.name === 'UserRejectedRequestError') return true;

  const text = [obj.shortMessage, obj.message, obj.details]
    .filter((v): v is string => typeof v === 'string')
    .join(' ')
    .toLowerCase();

  if (
    text.includes('user rejected') ||
    text.includes('user denied') ||
    text.includes('rejected the request') ||
    text.includes('cancelled by user')
  ) {
    return true;
  }

  if (obj.cause && obj.cause !== err) {
    return isRejectionError(obj.cause);
  }
  return false;
}

export function decodeVaultError(error: unknown): DecodedVaultError {
  if (isRejectionError(error)) {
    return {
      title: 'Transaction cancelled',
      message: 'You cancelled the request in your wallet. Nothing was sent.',
      isUserRejected: true,
    };
  }

  const errorName = findErrorName(error);
  if (errorName && KNOWN_CONTRACT_ERRORS[errorName]) {
    return {
      ...KNOWN_CONTRACT_ERRORS[errorName],
      isUserRejected: false,
    };
  }

  const fallbackMsg =
    error instanceof Error
      ? error.message
      : typeof error === 'object' && error !== null && 'shortMessage' in error
        ? String((error as { shortMessage: unknown }).shortMessage)
        : 'The transaction could not be completed. Please try again.';

  const lower = fallbackMsg.toLowerCase();
  if (lower.includes('insufficient funds')) {
    return {
      title: 'Insufficient balance for gas or value',
      message:
        'Your wallet does not have enough Base Sepolia ETH to cover this transaction.',
      isUserRejected: false,
    };
  }

  if (lower.includes('chain mismatch') || lower.includes('wrong network')) {
    return {
      title: 'Wrong network',
      message: 'Switch your wallet to Base Sepolia (chain ID 84532) and try again.',
      isUserRejected: false,
    };
  }

  return {
    title: 'Transaction failed',
    message: fallbackMsg.length > 220 ? `${fallbackMsg.slice(0, 220)}…` : fallbackMsg,
    isUserRejected: false,
  };
}

export function formatSwitchChainError(error: unknown): {
  tone: 'warning' | 'error';
  title: string;
  message: string;
} {
  const decoded = decodeVaultError(error);
  return {
    tone: decoded.isUserRejected ? 'warning' : 'error',
    title: decoded.isUserRejected ? 'Network switch cancelled' : 'Network switch failed',
    message: decoded.isUserRejected
      ? 'Please switch your wallet to Base Sepolia (chain ID 84532) to continue.'
      : decoded.message,
  };
}
