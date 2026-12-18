import { createConfig, fallback, http } from 'wagmi';
import { baseSepolia } from 'wagmi/chains';
import { injected } from 'wagmi/connectors';
import { VAULT_CONFIG } from '../contracts/config';

export const wagmiConfig = createConfig({
  chains: [baseSepolia],
  connectors: [injected()],
  transports: {
    [baseSepolia.id]: fallback(
      VAULT_CONFIG.rpcUrls.map((url) => http(url, { timeout: 12_000 })),
      { rank: false },
    ),
  },
  ssr: false,
});
