# SPEC.md — Project Specification

> **Status**: `FINALIZED`
>
> ⚠️ **Planning Lock**: No code may be written until this spec is marked `FINALIZED`.

## Vision
A single-vault, multi-asset Solidity smart contract (`MilestoneEscrowVault`) where a client proposes milestone terms, a provider explicitly consents before funds are locked, payments release piece by piece upon approval or review timeout, and disagreements resolve through a neutral arbiter with bounded deadlines so no participant's silence can lock funds.

## Goals
1. **Multi-Asset Milestone Custody** — Support native ETH (`address(0)`) and standard ERC-20 tokens with `SafeERC20` and exact balance-diff checks on deposit.
2. **Race-Free Liveness & Dispute Resolution** — Enforce bounded `deliveryWindow`, `reviewWindow`, and `arbitrationWindow` clocks with work-aware stale-dispute fallback so funds can never be permanently frozen.
3. **Pull-Over-Push Solvency** — Credit all payouts to `claimableBalances` and enforce CEI + `ReentrancyGuardTransient` on `withdraw(address token)` with exact-sum accounting invariants.
4. **Production-Grade Verification** — Ship deterministic unit tests, attack mocks, stateless fuzzing, `fail_on_revert = true` invariant tests, GitHub Actions CI with Slither (`fail-on: medium`), and Base Sepolia deployment script.

## Non-Goals (Out of Scope for v1)
- Next.js + wagmi / viem wallet frontend (v2)
- Arbiter basis-point fee cuts and fee-splitting logic (v2)
- Off-chain metadata database (titles, descriptions, IPFS uploads, SIWE auth) (v2)
- Partial milestone funding or post-funding edits (v2)
- Multi-arbiter voting, EIP-712 gasless approvals, or upgradable proxies (v2)
- Mainnet deployment, external audit, or subgraph / event indexer (v2)

## Constraints
- **Compiler & EVM**: Solidity `0.8.39` with `evm_version = "cancun"`
- **Dependencies**: OpenZeppelin Contracts pinned at `@v5.7.0` (`ReentrancyGuardTransient`, `SafeERC20`, `SafeCast`)
- **Toolchain**: Foundry (`forge`, `cast`, `anvil`) and Slither (`fail-on: medium`)
- **Target Contract Size**: ~300–350 lines of core Solidity (`MilestoneEscrowVault.sol`)
- **Window Bounds**:
  - `deliveryWindow`: 1 day to 180 days (per milestone, `uint64`)
  - `reviewWindow`: 1 day to 30 days (per escrow, `uint64`)
  - `arbitrationWindow`: 3 days to 30 days (per escrow, `uint64`)
- **Role & Milestone Limits**: 3 distinct non-zero roles (`client`, `provider`, `arbiter`); `MAX_MILESTONES = 20`

## Success Criteria
- [ ] `IMilestoneEscrowVault.sol` and `MilestoneEscrowVault.sol` implement the complete v1 state machine and 5-slot / 3-slot storage layout
- [ ] `forge fmt --check` and `forge build --sizes` succeed cleanly with `solc 0.8.39` (`cancun`)
- [ ] Unit tests, attack mock tests, and stateless fuzz tests pass 100%
- [ ] Stateful invariant tests (`fail_on_revert = true`) pass with exact-sum, solvency, and completion invariants + `afterInvariant()` logging
- [ ] Slither passes with 0 medium/high/critical findings (`fail-on: medium`)
- [ ] `.github/workflows/ci.yml`, `script/Deploy.s.sol`, `slither.config.json`, `foundry.toml`, and `README.md` are complete and verified

---

*Last updated: 2026-12-15*
