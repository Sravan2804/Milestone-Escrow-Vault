export function buildEscrowShareUrl(
  escrowId: bigint,
  origin?: string,
  pathname?: string,
): string {
  const resolvedOrigin =
    origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  const resolvedPath =
    pathname ?? (typeof window !== 'undefined' ? window.location.pathname : '/');
  const normalizedPath = resolvedPath.endsWith('/')
    ? resolvedPath
    : `${resolvedPath}/`;
  return `${resolvedOrigin}${normalizedPath}#/escrow/${escrowId.toString()}`;
}

export interface InviteMessageParams {
  escrowId: bigint;
  role: 'provider' | 'arbiter';
  totalFormatted: string;
  symbol: string;
  escrowTitle?: string;
  url: string;
}

export function buildInviteMessage(params: InviteMessageParams): string {
  const titlePart = params.escrowTitle ? ` ("${params.escrowTitle}")` : '';
  if (params.role === 'provider') {
    return [
      `I created Milestone Escrow #${params.escrowId.toString()}${titlePart} for ${params.totalFormatted} ${params.symbol} on Base Sepolia.`,
      '',
      'Next step: open the link below, connect your Provider wallet, review the milestones and deadlines, and click "Accept Escrow". Once you accept, I will fund the escrow.',
      params.url,
    ].join('\n');
  }

  return [
    `I listed your wallet as the neutral arbiter for Milestone Escrow #${params.escrowId.toString()}${titlePart} (${params.totalFormatted} ${params.symbol}) on Base Sepolia.`,
    '',
    'No action is needed unless a dispute is raised. You can review the escrow terms here:',
    params.url,
  ].join('\n');
}
