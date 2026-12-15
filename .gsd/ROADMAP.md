---
milestone: Milestone Escrow Vault v1
version: 1.0.0
updated: 2026-12-15T21:56:00Z
---

# Roadmap

> **Current Phase:** 4 - CI, Deployment & Verification
> **Status:** complete

## Must-Haves (from SPEC)

- [x] Two-step setup before funding (`createEscrow` -> `acceptEscrow` -> `fundEscrow`) + `cancelEscrow`
- [x] Multi-asset custody (ETH `address(0)` + ERC-20 with `SafeERC20`, `code.length` check, exact balance-diff check)
- [x] Complete race-free liveness clocks (`deliveryWindow`, `reviewWindow`, `arbitrationWindow`) + work-aware stale-dispute fallback
- [x] Pull-over-push `withdraw(address token)` with CEI + `ReentrancyGuardTransient`
- [x] Unit tests, mocks, stateless fuzzing, `fail_on_revert = true` invariants, CI + Slither, Deploy script, and README

---

## Phases

### Phase 1: Toolchain & Foundation
**Status:** ✅ Complete
**Objective:** Install Foundry and Slither, initialize `foundry.toml`, OpenZeppelin `@v5.7.0`, and `forge-std`.
**Plans:**
- [x] Plan 1.1: Install toolchain & configure `foundry.toml` + `slither.config.json`

---

### Phase 2: Core Smart Contract
**Status:** ✅ Complete
**Objective:** Implement `IMilestoneEscrowVault.sol` and `MilestoneEscrowVault.sol`.
**Depends on:** Phase 1
**Plans:**
- [x] Plan 2.1: Author `IMilestoneEscrowVault.sol`
- [x] Plan 2.2: Author `MilestoneEscrowVault.sol`

---

### Phase 3: Testing & Invariants
**Status:** ✅ Complete
**Objective:** Implement mocks, unit/fuzz tests, and bounded stateful invariant tests.
**Depends on:** Phase 2
**Plans:**
- [x] Plan 3.1: Mocks and deterministic + stateless fuzz unit suite
- [x] Plan 3.2: Stateful `Handler.sol` and `SolvencyInvariant.t.sol`

---

### Phase 4: CI, Deployment & Verification
**Status:** ✅ Complete
**Objective:** Add `Deploy.s.sol`, `.github/workflows/ci.yml`, `README.md`, and run full verification (`fmt`, `build --sizes`, `test`, `slither`).
**Depends on:** Phase 3
**Plans:**
- [x] Plan 4.1: Deployment script, CI workflow, and comprehensive README
- [x] Plan 4.2: Full verification and static analysis audit

---

## Progress Summary

| Phase | Status | Plans | Complete |
|-------|--------|-------|----------|
| 1 | ✅ | 1/1 | 100% |
| 2 | ✅ | 2/2 | 100% |
| 3 | ✅ | 2/2 | 100% |
| 4 | ✅ | 2/2 | 100% |
