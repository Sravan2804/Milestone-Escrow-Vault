# Milestone Escrow Vault (v1)

A single-vault, multi-asset Solidity smart contract where a client proposes milestone terms, a provider explicitly consents before funds are locked, payments release piece by piece upon approval or review timeout, and disagreements resolve through a neutral arbiter with bounded deadlines so no participant's silence can lock funds.

## Architecture & Specifications

| Dimension | Specification |
| --- | --- |
| **Compiler & EVM** | Solidity `0.8.39` (`evm_version = "cancun"`) |
| **Dependencies** | OpenZeppelin Contracts `@v5.7.0` (`ReentrancyGuardTransient`, `SafeERC20`, `SafeCast`) |
| **Assets** | Native ETH (`address(0)`) and standard ERC-20 tokens (verified with exact deposit balance-diff checks) |
| **Role Model** | Three distinct, non-zero roles per escrow: `client`, `provider`, `arbiter` |
| **Milestone Cap** | `MAX_MILESTONES = 20` via `MilestoneInput[]` structs |
| **Window Bounds** | `deliveryWindow`: 1d–180d · `reviewWindow`: 1d–30d · `arbitrationWindow`: 3d–30d |
| **Target Network** | Base Sepolia (source verification via Blockscout) |

## State Machine

### Escrow Lifecycle
```mermaid
stateDiagram-v2
    [*] --> Created: createEscrow() [client]
    Created --> Accepted: acceptEscrow() [provider]
    Created --> Cancelled: cancelEscrow() [client]
    Accepted --> Cancelled: cancelEscrow() [client]
    Accepted --> Funded: fundEscrow() [client]
    Funded --> Completed: Final milestone settled
    Funded --> Funded: Non-final milestone settled
```

### Milestone Lifecycle (when Escrow is `Funded`)
```mermaid
stateDiagram-v2
    [*] --> Pending
    Pending --> Submitted: submitMilestone() [< fundedAt + deliveryWindow]
    Pending --> Resolved: refundExpiredMilestone() [>= fundedAt + deliveryWindow]
    Pending --> Disputed: raiseDispute() [provider, < fundedAt + deliveryWindow]
    Submitted --> Approved: approveMilestone() [client, any time]
    Submitted --> TimedOut: claimTimedOutMilestone() [provider, >= statusChangedAt + reviewWindow]
    Submitted --> Disputed: raiseDispute() [client, < statusChangedAt + reviewWindow]
    Disputed --> Resolved: resolveDispute() [arbiter, < statusChangedAt + arbitrationWindow]
    Disputed --> Resolved: claimStaleDispute() [client/provider, >= statusChangedAt + arbitrationWindow]
```

## Storage Layout

- **`Escrow` (5 slots / 160 bytes)**:
  - Slot 0: `address client` (20B) + `uint64 reviewWindow` (8B) + `EscrowStatus status` (1B) + `uint8 milestoneCount` (1B) + `uint8 settledCount` (1B) = 31B
  - Slot 1: `address provider` (20B) + `uint64 arbitrationWindow` (8B) = 28B
  - Slot 2: `address arbiter` (20B)
  - Slot 3: `address token` (20B) + `uint64 fundedAt` (8B) = 28B
  - Slot 4: `uint128 totalAmount` (16B) + `uint128 remainingBalance` (16B) = 32B
- **`Milestone` (3 slots / 96 bytes)**:
  - Slot 0: `uint128 amount` (16B) + `MilestoneStatus status` (1B) + `uint64 statusChangedAt` (8B) = 25B
  - Slot 1: `uint64 deliveryWindow` (8B)
  - Slot 2: `bytes32 deliverableHash` (32B)

## Threat Model & Security Guarantees

1. **Reentrancy (`ReentrancyGuardTransient` + CEI)**: `fundEscrow` and `withdraw` use EIP-1153 transient storage guards (`TLOAD`/`TSTORE`) and mutate all state (`claimableBalances`, `totalClaimable`, `totalLocked`, `remainingBalance`) before any external call.
2. **Pull-Over-Push Payments (DoS Isolation)**: No milestone settlement pushes funds directly. Credits accumulate in `claimableBalances[account][token]`, so a reverting receiver contract cannot block counterparties from withdrawing their funds.
3. **Fee-on-Transfer & Non-Contract Token Defense**: `createEscrow` validates `token == address(0) || token.code.length > 0`, and `fundEscrow` enforces `balanceAfter - balanceBefore == totalAmount` via `SafeERC20`.
4. **Race-Free Liveness Clocks**: Strict `<` vs `>=` deadline inequalities ensure `raiseDispute` cannot front-run an expired delivery refund or expired review timeout, and `resolveDispute` cannot race `claimStaleDispute`.
5. **Work-Aware Stale Dispute Fallback & Zero-Dust Splits**: If an arbiter stalls past `arbitrationWindow`, `claimStaleDispute` awards 0% to the provider if `deliverableHash == bytes32(0)`, or a 50/50 split (`providerAmount = amount / 2`, `clientAmount = amount - providerAmount`) if work was submitted.
6. **Solvency Under Forced Asset Transfers**: The vault omits `receive()`/`fallback()` to reject accidental ETH transfers, while invariants guarantee `vaultBalance(token) >= totalLocked[token] + totalClaimable[token]` even under forced ETH (`SELFDESTRUCT`/coinbase) or direct ERC-20 transfers.

## Verification & Metrics

### Test Suite & Invariants
- **Unit & Stateless Fuzz (`test/unit/MilestoneEscrowVault.t.sol`)**: 21/21 tests passing (256 fuzz runs per fuzz test).
- **Stateful Invariants (`test/invariant/SolvencyInvariant.t.sol`)**: `fail_on_revert = true`, 256 runs, 16,384 calls, 0 reverts:
  - `invariant_ExactLockedSum`
  - `invariant_ExactClaimableSum`
  - `invariant_VaultSolvency`
  - `invariant_TerminalStateConsistency`

### Coverage (`src/MilestoneEscrowVault.sol`)
- **Lines**: 100.00% (189/189)
- **Statements**: 99.61% (256/257)
- **Branches**: 98.00% (49/50)
- **Functions**: 100.00% (21/21)

### Gas Snapshot (`MilestoneEscrowVault`, Runtime Size: 10,710 B)
| Function | Min | Avg | Median | Max |
| --- | ---: | ---: | ---: | ---: |
| `createEscrow` | 23,776 | 207,892 | 192,656 | 1,133,630 |
| `acceptEscrow` | 26,024 | 32,713 | 32,728 | 32,740 |
| `cancelEscrow` | 26,031 | 28,020 | 26,319 | 30,743 |
| `fundEscrow` | 26,621 | 82,153 | 82,127 | 110,748 |
| `submitMilestone` | 31,056 | 62,997 | 63,092 | 63,092 |
| `approveMilestone` | 29,008 | 80,997 | 97,368 | 98,757 |
| `claimTimedOutMilestone` | 31,343 | 65,244 | 65,244 | 99,146 |
| `refundExpiredMilestone` | 33,353 | 74,165 | 82,073 | 99,161 |
| `raiseDispute` | 28,841 | 35,846 | 34,509 | 40,473 |
| `resolveDispute` | 29,033 | 120,363 | 124,338 | 124,422 |
| `claimStaleDispute` | 28,847 | 112,634 | 124,325 | 124,325 |
| `withdraw` | 41,338 | 41,438 | 41,338 | 67,485 |

### Static Analysis (Slither)
`slither . --config-file slither.config.json --fail-medium` exits with `0` (0 High, 0 Medium, 0 Low findings; only informational `timestamp` and `low-level-calls` notices).

## Usage

### Local Build & Test
```bash
forge fmt --check
forge build --sizes
forge test -vv
forge coverage --report summary
slither . --config-file slither.config.json --fail-medium
```

### Deploy & Verify on Base Sepolia
1. Import encrypted deployer keystore:
   ```bash
   cast wallet import deployer --interactive
   ```
2. Deploy and verify on Blockscout:
   ```bash
   forge script script/Deploy.s.sol:Deploy \
     --rpc-url base_sepolia \
     --account deployer \
     --broadcast \
     --verify \
     --verifier blockscout \
     --verifier-url https://base-sepolia.blockscout.com/api/
   ```
- **Base Sepolia Deployment**: _Pending broadcast (run step 2 above to deploy and populate Blockscout link)._
