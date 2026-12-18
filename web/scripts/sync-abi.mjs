import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const artifactPath = resolve(
  __dirname,
  '../../out/MilestoneEscrowVault.sol/MilestoneEscrowVault.json',
);
const outPath = resolve(__dirname, '../src/contracts/milestoneEscrowVaultAbi.ts');

const artifact = JSON.parse(readFileSync(artifactPath, 'utf8'));
if (!Array.isArray(artifact.abi)) {
  throw new Error(`Expected ABI array in ${artifactPath}`);
}

mkdirSync(dirname(outPath), { recursive: true });

const content = `// Auto-generated from out/MilestoneEscrowVault.sol/MilestoneEscrowVault.json
// Run \`npm run sync-abi\` after rebuilding the Foundry contract.

export const milestoneEscrowVaultAbi = ${JSON.stringify(artifact.abi, null, 2)} as const;
`;

writeFileSync(outPath, content, 'utf8');
console.log(`Wrote ${artifact.abi.length} ABI entries to ${outPath}`);
