# Milestone Escrow Vault

A non-custodial, milestone-based escrow smart contract built with Solidity and Foundry, supporting both native ETH and standard ERC-20 tokens (e.g., USDC). Designed around a strict pull-over-push payment model, race-free timeout boundaries, and work-aware dispute fallbacks.

**Deployed & Verified on Base Sepolia:** [`0x401eff4ccaa06618c159004fb12daad9e4aed1c5`](https://base-sepolia.blockscout.com/address/0x401eff4ccaa06618c159004fb12daad9e4aed1c5)

---

## Key Features

- **Multi-Asset Support:** Handles native ETH (`address(0)`) and standard ERC-20 tokens (6- and 18-decimal), explicitly rejecting fee-on-transfer tokens via balance-delta checks.
- **Pull-Over-Push Accounting:** Approved payouts, refunds, and dispute splits credit internal `claimableBalances` rather than pushing transfers, isolating reentrancy and reverting-receiver DoS vectors.
- **Strict Role Separation:** Enforces three distinct, non-zero addresses per escrow (`client`, `provider`, `arbiter`).
- **Race-Free Timeout Guarantees:** Exact boundary checks (`<` vs. `>=`) ensure delivery deadlines, client review windows, and arbitration windows never overlap ambiguously.
- **Work-Aware Stale Dispute Fallback:** If an arbiter becomes unresponsive past `arbitrationWindow`, funds can be settled permissionlessly without permanent lockup.
- **Zero-Dust Arbitration Splits:** Dispute resolution splits account for every wei (`providerShare + clientShare == milestone.amount`).

---

## Live Deployment & On-Chain Proof (Base Sepolia)

| Parameter | Value |
| :--- | :--- |
| **Network** | Base Sepolia (Chain ID `84532`) |
| **Contract Address** | [`0x401eff4ccaa06618c159004fb12daad9e4aed1c5`](https://base-sepolia.blockscout.com/address/0x401eff4ccaa06618c159004fb12daad9e4aed1c5) |
| **Verification** | Verified on Blockscout |
| **Compiler** | Solidity `0.8.39` (Foundry) |

### Executed Happy-Path Lifecycle (Escrow `#0`)

A full end-to-end native ETH escrow lifecycle was executed live on Base Sepolia across distinct Client and Provider wallets:

| Step | Action | Role | Transaction Hash |
| :---: | :--- | :--- | :--- |
| 1 | `createEscrow` | Client | [`0xbfc8aa5c...58dba2a5`](https://base-sepolia.blockscout.com/tx/0xbfc8aa5c0a87c7fcc205cf6504f072eec2c476c1d6831ea9b26e56d358dba2a5) |
| 2 | `acceptEscrow` | Provider | [`0x81118a40...457c81b5`](https://base-sepolia.blockscout.com/tx/0x81118a40c77a9f04434f34af72193f9bd29e9194e8a72d4256987c81457c81b5) |
| 3 | `fundEscrow` | Client | [`0xf93ebd27...9a220493`](https://base-sepolia.blockscout.com/tx/0xf93ebd27a1c2d19157b714dfa1e2d739dd96139373792c7c72b877709a220493) |
| 4 | `submitMilestone` | Provider | [`0xcb88058e...8a85aa44`](https://base-sepolia.blockscout.com/tx/0xcb88058e5cf8f032b4d99531199a8ab33d708982263d818e5f5fa00e8a85aa44) |
| 5 | `approveMilestone` | Client | [`0x87dab77d...8ed3dbcc`](https://base-sepolia.blockscout.com/tx/0x87dab77d03a3aca8f1a59097566b6734bf8f43a527408a4c0116a4788ed3dbcc) |
| 6 | `withdraw` | Provider | [`0x70607c99...037d56690`](https://base-sepolia.blockscout.com/tx/0x70607c99f132210a3a8930d9825e05da5f80bd61aea01493f20690b037d56690) |

---

## Architecture & State Machine

### Escrow Lifecycle
```text
Created ──► Accepted ──► Funded ──► Completed (all milestones settled)
   │            │
   └──► Cancelled ◄──┘ (Client can cancel only before funding)
```

### Milestone Lifecycle (within a `Funded` Escrow)
```text
Pending ──(submitMilestone)──► Submitted ──(approveMilestone / claimTimedOutMilestone)──► Settled
   │                               │
   ├──(refundExpiredMilestone)─────┼──► Settled (refunded to Client)
   │                               │
   └──────(raiseDispute)───────────┴──► Disputed ──(resolveDispute / claimStaleDispute)──► Settled
```

---

## Testing, Invariant Fuzzing & Coverage

The test suite combines deterministic unit tests, property-based fuzz tests (256 runs each), and stateful invariant fuzzing with a dedicated `Handler` contract (including unsolicited ETH/token donations).

- **Unit & Fuzz Tests:** 21 / 21 passing (`0` failed)
- **Stateful Invariant Tests:** 4 / 4 invariants passing across **256 runs / 16,384 calls** (`0` reverts):
  - `invariant_VaultSolvency`: Contract balance is always `>= totalLocked + totalClaimable` (resilient to direct donations).
  - `invariant_ExactLockedSum`: `totalLocked` matches the exact sum of all unsettled milestone amounts.
  - `invariant_ExactClaimableSum`: `totalClaimable` matches the exact sum of all user `claimableBalances`.
  - `invariant_TerminalStateConsistency`: Escrows transition to `Completed` if and only if all milestones are settled.

- **Static Analysis (Slither):** `0` High, `0` Medium findings across 102 detectors (only expected `timestamp` and `low-level-calls` notices).

### Coverage (`src/MilestoneEscrowVault.sol`)

| Metric | Coverage | Ratio |
| :--- | :---: | :---: |
| **Lines** | **99.47%** | `188 / 189` |
| **Statements** | **98.44%** | `253 / 257` |
| **Branches** | **94.00%** | `47 / 50` |
| **Functions** | **100.00%** | `21 / 21` |

---

## Gas Benchmarks & Contract Size

Measured with `forge test --gas-report` and `forge build --sizes`:

- **Deployment Cost:** `2,369,302` gas
- **Runtime Bytecode Size:** `10,710` bytes (`13,866` bytes margin under the 24,576-byte EIP-170 limit)
- **Initcode Size:** `10,738` bytes (`38,414` bytes margin)

| Function | Min Gas | Avg Gas | Median Gas | Max Gas |
| :--- | :---: | :---: | :---: | :---: |
| `createEscrow` | 23,776 | 250,519 | 240,957 | 1,133,630 |
| `acceptEscrow` | 26,024 | 32,724 | 32,728 | 32,740 |
| `cancelEscrow` | 26,031 | 30,693 | 30,703 | 30,743 |
| `fundEscrow` | 26,621 | 80,857 | 82,127 | 110,748 |
| `submitMilestone` | 31,056 | 62,969 | 63,092 | 63,116 |
| `approveMilestone` | 29,008 | 80,791 | 80,292 | 98,769 |
| `claimTimedOutMilestone` | 31,343 | 78,667 | 80,669 | 99,158 |
| `refundExpiredMilestone` | 33,353 | 74,727 | 64,985 | 99,185 |
| `raiseDispute` | 28,841 | 37,312 | 34,533 | 40,485 |
| `resolveDispute` | 29,033 | 106,572 | 122,949 | 124,422 |
| `claimStaleDispute` | 28,847 | 105,403 | 101,701 | 124,474 |
| `withdraw` | 41,338 | 50,768 | 41,338 | 67,485 |

*(Full per-test benchmark stored in `.gas-snapshot`.)*

---

## Threat Model & Known Tradeoffs

- **Reentrancy & Receiver DoS:** Mitigated via Checks-Effects-Interactions, `ReentrancyGuard`, and pull-over-push `withdraw()`. A reverting receiver rolls back cleanly without blocking other participants.
- **Silence-Only Liveness:** Timeout claims (`claimTimedOutMilestone`, `refundExpiredMilestone`, `claimStaleDispute`) protect against unresponsive parties, not active collusion between an arbiter and a party.
- **ERC-20 Token Assumptions:** Standard ERC-20 tokens are supported; fee-on-transfer tokens are rejected at funding time. External token-level restrictions (e.g., USDC address blacklisting) or lost private keys cannot be overridden by the vault.
- **Stale Dispute Fallback:** If an arbiter fails to act before `arbitrationWindow` expires, `claimStaleDispute` applies a deterministic work-aware fallback split rather than leaving funds permanently locked.

---

## Local Development

```bash
# Build & check contract sizes
forge build --sizes

# Run unit, fuzz, and invariant tests
forge test

# Print gas report
forge test --gas-report

# Check formatting
forge fmt --check
```