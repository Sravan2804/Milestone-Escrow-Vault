import { formatTokenAmount } from '../../lib/format';

export interface TokenAmountProps {
  amount: bigint;
  decimals: number;
  symbol: string;
  maxFrac?: number;
  className?: string;
}

export function TokenAmount({
  amount,
  decimals,
  symbol,
  maxFrac = 6,
  className = '',
}: TokenAmountProps) {
  const formatted = formatTokenAmount(amount, decimals, maxFrac);
  const unitLabel = decimals === 18 ? 'wei' : 'base units';

  return (
    <span
      className={`font-mono tabular-nums whitespace-nowrap ${className}`}
      title={`${amount.toString()} ${unitLabel}`}
    >
      {formatted} <span className="font-sans font-medium opacity-80">{symbol}</span>
    </span>
  );
}
