# Milestone Escrow Vault Web App Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build and verify the production-minded, zero-backend `web/` frontend for the deployed Milestone Escrow Vault contract on Base Sepolia (`0x401eff4ccaa06618c159004fb12daad9e4aed1c5`), using the exact compiled ABI from `out/` and solving every anti-goal identified in the spec.

**Architecture:** Standalone React + TypeScript + Vite + Tailwind v4 SPA inside `web/` using `HashRouter` and `base: './'` so the same static bundle works on both GitHub Pages and Vercel. All chain state is read directly from Base Sepolia via `wagmi` v2 / `viem` v2 multicalls (with automatic fallback from `sepolia.base.org` to `base-sepolia-rpc.publicnode.com`) and synced to the chain's `block.timestamp` so deadlines and button visibility never drift from Solidity. Pure domain helpers (`format`, `hash`, `validation`, `actionMatrix`, `errors`, `localLabels`, `invite`) are fully TDD-tested in Vitest before UI wiring.

**Architecture Diagram:**

```mermaid
graph TD
    subgraph "Compiled Contract Ground Truth"
        OUT["out/MilestoneEscrowVault.sol/MilestoneEscrowVault.json"] -->|sync-abi script| ABI["web/src/contracts/milestoneEscrowVaultAbi.ts"]
    end

    subgraph "Core Pure Logic (Vitest Tested)"
        ABI --> ERR["errors.ts (27 custom + wallet errors)"]
        CFG["config.ts & types.ts"] --> FMT["format.ts (bigint & durations)"]
        CFG --> HASH["hash.ts (keccak256 / bytes32)"]
        CFG --> VAL["validation.ts (create & zero-dust split)"]
        CFG --> ACT["actionMatrix.ts (role/status/chainNow)"]
        LBL["localLabels.ts (safe localStorage)"]
        INV["invite.ts (URL & role invite copy)"]
    end

    subgraph "Web3 Hooks (wagmi v2 + viem v2)"
        ABI --> HOOKS["useChainClock / useVaultConstants / useVaultOverview / useEscrowDetail / useClaimableBalances / useTokenMetadata / useVaultWrite"]
        ERR --> HOOKS
        ACT --> HOOKS
    end

    subgraph "UI Shell & Routes (HashRouter)"
        HOOKS --> SHELL["Navbar / NetworkBanner / WithdrawDrawer / ConnectWalletModal / ToastViewport / Footer"]
        HOOKS --> P1["/#/ LandingPage"]
        HOOKS --> P2["/#/dashboard DashboardPage"]
        HOOKS --> P3["/#/create CreateEscrowPage"]
        HOOKS --> P4["/#/escrow/:id EscrowDetailPage"]
        P5["/#/guide GuidePage"]
        LBL --> P2
        LBL --> P3
        LBL --> P4
        INV --> P3
        INV --> P4
    end
```

**Tech Stack:** React 19, TypeScript (strict), Vite, Tailwind CSS v4, `react-router-dom` (`HashRouter`), `wagmi` v2, `viem` v2, `@tanstack/react-query`, `lucide-react`, Vitest + React Testing Library + jsdom.

**Spec:** [2026-12-18-milestone-escrow-vault-web-design.md](file:///Users/ramasravang/Documents/GitHub/Milestone%20Escrow%20Vault/docs/superpowers/specs/2026-12-18-milestone-escrow-vault-web-design.md)

## Global Constraints

- App lives in `web/`; existing Foundry contract files and CI workflows remain untouched.
- Network hardcoded to Base Sepolia (`chainId: 84532`); no multi-chain selector.
- Vault address: `0x401eff4ccaa06618c159004fb12daad9e4aed1c5`; deployment block baseline: `73052090n` (`0x45aafba`).
- RPC transport: `https://sepolia.base.org` primary, `https://base-sepolia-rpc.publicnode.com` fallback.
- Explorer base URL: `https://base-sepolia.blockscout.com`.
- Native ETH sentinel: `0x0000000000000000000000000000000000000000`; Base Sepolia USDC preset: `0x036CbD53842c5426634e7929541eC2318f3dCF7e`.
- Exact compiled ABI extracted from `out/MilestoneEscrowVault.sol/MilestoneEscrowVault.json` (66 entries, 27 errors including OZ errors).
- `HashRouter` + Vite `base: './'` for universal GitHub Pages / Vercel static hosting.
- Theme: Warm light clearinghouse default (`#F6F7F9` canvas, `#FFFFFF` surface, `#DDE2EA` border, `#0F172A` primary ink, `#1D4ED8` accent) + persistent Dark Slate toggle (`#0B0E14`, `#131822`, `#1F2937`, `#F1F5F9`, `#2563EB`).
- Injected wallets only (`injected()`); no WalletConnect Project ID required.
- All token amounts and arbitration splits use `bigint` exclusively (zero floating-point math).
- Device-local labels/notes stored safely in `localStorage`, always visibly marked *"Saved on this device only — not stored on-chain."*
- All jargon explained in plain English inline and on `/#/guide`.

## Review Focus

1. **Exact boundary timestamps (`chainNow === deadline`):** `submitMilestone`, `raiseDispute`, and `resolveDispute` MUST be hidden/disabled at `chainNow === deadline` (strict `<`), while `refundExpiredMilestone`, `claimTimedOutMilestone`, and `claimStaleDispute` MUST unlock at `chainNow === deadline` (inclusive `>=`). Covered in Task 2 (`actionMatrix.test.ts`).
2. **Odd-wei arbitration & stale dispute splits (`1n`, `3n`, `1000000000000000001n`):** `providerAmount + clientAmount === amount` with zero dust, and `claimStaleDispute` floors `amount / 2n` so Client receives the extra wei. Covered in Task 2 (`validation.test.ts`).
3. **Invalid ERC-20 & extra-decimal inputs:**Entering `"1.1234567"` for a 6-decimal USDC escrow, `"0"`, negative numbers, or an EOA token address (`bytecode === undefined`) must be rejected inline with a clear reason. Covered in Task 2 (`format.test.ts`, `validation.test.ts`).
4. **Arbitration window floor:** Creating an escrow with a `1 day` (`86400`) arbitration window MUST be rejected (contract requires `>= 3 days` / `259200s`), and no `1 Day` preset button may appear for Arbitration Window. Covered in Task 2 (`validation.test.ts`) and Task 6 (`CreateEscrowPage`).
5. **Unsafe deliverable text & corrupt `localStorage`:** Locally saved deliverable strings starting with `javascript:` or `data:` must never render as clickable `<a href>` links; corrupt JSON or throwing `localStorage` (private mode) must never crash any page. Covered in Task 2 (`localLabels.test.ts`, `hash.test.ts`).

---

### Task 1: Scaffold `web/`, Bundle Exact Compiled ABI, Design Tokens & Core Config

**Files:**
- Create: `web/package.json`
- Create: `web/tsconfig.json`
- Create: `web/vite.config.ts`
- Create: `web/vitest.config.ts`
- Create: `web/index.html`
- Create: `web/scripts/sync-abi.mjs`
- Create: `web/src/index.css`
- Create: `web/src/contracts/config.ts`
- Create: `web/src/contracts/milestoneEscrowVaultAbi.ts`
- Create: `web/src/contracts/erc20Abi.ts`
- Create: `web/src/contracts/types.ts`
- Create: `web/src/lib/wagmi.ts`
- Create: `web/src/lib/theme.ts`
- Create: `web/src/test/setup.ts`

**Interfaces:**
- Produces:
  - `VAULT_CONFIG`: `{ chainId: 84532, contractAddress: Address, deployBlock: 73052090n, blockExplorerUrl: string, rpcUrls: readonly string[], nativeToken: Address, usdcPreset: Address }`
  - `VAULT_FALLBACK_CONSTANTS`: `{ maxMilestones: 20, minDeliveryWindow: 86400n, maxDeliveryWindow: 15552000n, minReviewWindow: 86400n, maxReviewWindow: 2592000n, minArbitrationWindow: 259200n, maxArbitrationWindow: 2592000n }`
  - `milestoneEscrowVaultAbi` (exact 66-entry typed `as const` ABI copied from `../out/MilestoneEscrowVault.sol/MilestoneEscrowVault.json`)
  - `erc20Abi` (typed `as const` minimal ERC-20 ABI: `symbol`, `decimals`, `name`, `balanceOf`, `allowance`, `approve`)
  - `EscrowStatus`, `MilestoneStatus`, `UserRole`, `EscrowRecord`, `MilestoneRecord`, `TokenMeta`, `VaultConstants`, `ResolvedOutcome`, `EscrowEventEntry`
  - `wagmiConfig` (Base Sepolia, `injected()`, `fallback([http(sepolia.base.org), http(publicnode)])`)
  - `getInitialTheme()`, `applyTheme(theme: 'light' | 'dark')`, `useTheme()`

- [ ] **Step 1: Initialize `web/package.json` and install dependencies**
  Create `web/package.json` with scripts `dev`, `build`, `preview`, `typecheck`, `test`, `test:run`, `sync-abi`, and install `react`, `react-dom`, `react-router-dom`, `wagmi`, `viem`, `@tanstack/react-query`, `lucide-react`, plus devDeps `typescript`, `vite`, `@vitejs/plugin-react`, `tailwindcss`, `@tailwindcss/vite`, `@types/react`, `@types/react-dom`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`.
- [ ] **Step 2: Configure TypeScript strict mode, Vite (`base: './'`), Vitest (`jsdom`), `index.html` (Google Fonts `Inter` + `JetBrains Mono` + inline anti-FOUC theme script)**
- [ ] **Step 3: Run `forge build`, write `web/scripts/sync-abi.mjs`, and run it to generate `web/src/contracts/milestoneEscrowVaultAbi.ts`**
  Ensure `out/MilestoneEscrowVault.sol/MilestoneEscrowVault.json` is freshly built with `forge build` before running `node web/scripts/sync-abi.mjs`. Verify output exports `milestoneEscrowVaultAbi` with all 66 entries (26 functions, 13 events, 27 errors) typed `as const`.
- [ ] **Step 4: Write `web/src/index.css` with Tailwind v4 and exact Light (Warm Clearinghouse) + Dark (Institutional Slate) CSS variables, `tabular-nums` helper, focus rings, and `prefers-reduced-motion` guard**
- [ ] **Step 5: Write `config.ts`, `erc20Abi.ts`, `types.ts`, `wagmi.ts`, `theme.ts`, and `test/setup.ts`**
- [ ] **Step 6: Verify scaffold compiles cleanly**
  Run: `cd web && npm run typecheck`
  Expected: EXIT 0, zero TypeScript errors.

---

### Task 2: Pure Domain Libraries (TDD — Red/Green)

**Files:**
- Create: `web/src/lib/format.ts`
- Create: `web/src/lib/hash.ts`
- Create: `web/src/lib/validation.ts`
- Create: `web/src/lib/actionMatrix.ts`
- Create: `web/src/contracts/errors.ts`
- Create: `web/src/lib/localLabels.ts`
- Create: `web/src/lib/invite.ts`
- Test: `web/src/__tests__/format.test.ts`
- Test: `web/src/__tests__/hash.test.ts`
- Test: `web/src/__tests__/validation.test.ts`
- Test: `web/src/__tests__/actionMatrix.test.ts`
- Test: `web/src/__tests__/errors.test.ts`
- Test: `web/src/__tests__/localLabels.test.ts`
- Test: `web/src/__tests__/invite.test.ts`

**Interfaces:**
- Produces:
  - `format.ts`: `truncateAddress(addr)`, `formatTokenAmount(amount, decimals, maxFrac?)`, `parseTokenAmount(raw, decimals) -> { ok: true, value: bigint } | { ok: false, error: string }`, `formatDuration(seconds)`, `formatCountdown(secondsRemaining)`, `formatTimestamp(unixSeconds)`, `explorerAddressUrl(addr)`, `explorerTxUrl(hash)`, `isSafeHttpUrl(text)`
  - `hash.ts`: `hashDeliverableText(input) -> { ok: true, hash: Hex } | { ok: false, error: string }`, `validateRawBytes32(input) -> { ok: true, hash: Hex } | { ok: false, error: string }`, `ZERO_BYTES32`
  - `validation.ts`: `validateCreateEscrowInput(input, constants) -> CreateEscrowValidation`, `computeSplitByBps(amount, bps) -> { providerAmount: bigint, clientAmount: bigint }`, `computeSplitByProviderAmount(amount, providerAmount)`, `computeStaleDisputeSplit(amount, deliverableHash)`
  - `actionMatrix.ts`: `getUserRole(escrow, address) -> UserRole`, `getEscrowActions(escrow, role) -> EscrowActionDescriptor[]`, `getMilestoneActions(escrow, milestone, role, chainNow) -> MilestoneActionResult`, `getNextStepSummary(escrow, milestones, role, chainNow) -> string`
  - `errors.ts`: `decodeVaultError(error) -> { title: string, message: string, isUserRejected: boolean }` covering all 27 compiled ABI errors + wallet/RPC rejections
  - `localLabels.ts`: `loadEscrowLabel(escrowId)`, `saveEscrowLabel(escrowId, patch)`, `loadMilestoneLabel(escrowId, milestoneId)`, `saveMilestoneLabel(escrowId, milestoneId, patch)` (never throws on corrupt JSON or blocked storage)
  - `invite.ts`: `buildEscrowShareUrl(escrowId, origin?, pathname?)`, `buildInviteMessage({ escrowId, role, totalFormatted, symbol, escrowTitle?, url })`

- [ ] **Step 1: Write failing tests for all 7 pure modules**
  Include explicit tests for every Review Focus item:
  - Exact boundary `chainNow === deadline - 1`, `deadline`, `deadline + 1` across every EscrowStatus × MilestoneStatus × Role.
  - Odd-wei splits: `1n`, `3n`, `1000000000000000001n` (`providerAmount + clientAmount === amount`; stale dispute floors `amount / 2n`).
  - USDC 6-decimal extra fraction rejection (`"1.1234567"`), zero/negative amounts, `uint128` overflow sum.
  - Arbitration window `86400n` (1 day) rejected; `259200n` (3 days) accepted.
  - Milestone count `0` and `21` rejected; `20` accepted.
  - `javascript:` / `data:` URLs rejected by `isSafeHttpUrl`.
  - Corrupt JSON & throwing `localStorage` handled gracefully.
  - All 27 custom errors + `UserRejectedRequestError` decoded cleanly.
- [ ] **Step 2: Run Vitest to confirm tests fail before implementation**
  Run: `cd web && npm run test:run`
  Expected: FAIL (missing modules).
- [ ] **Step 3: Implement all 7 modules with clean types and concise doc comments**
- [ ] **Step 4: Run Vitest to verify all tests pass**
  Run: `cd web && npm run test:run`
  Expected: PASS (all unit tests green).

---

### Task 3: Web3 Data & Transaction Hooks

**Files:**
- Create: `web/src/hooks/useChainClock.ts`
- Create: `web/src/hooks/useVaultConstants.ts`
- Create: `web/src/hooks/useVaultOverview.ts`
- Create: `web/src/hooks/useEscrowDetail.ts`
- Create: `web/src/hooks/useClaimableBalances.ts`
- Create: `web/src/hooks/useTokenMetadata.ts`
- Create: `web/src/hooks/useVaultWrite.ts`
- Create: `web/src/components/shared/ToastProvider.tsx`

**Interfaces:**
- Produces:
  - `useChainClock()` → `{ chainNow: bigint, confirmedBlockTimestamp: bigint | null, isSynced: boolean, syncError: boolean, resync: () => Promise<void> }` (fetches Base Sepolia `getBlock()`, exposes the last confirmed `block.timestamp`, computes offset, and ticks `chainNow` every 1s for smooth countdowns; timeout actions must stay disabled until `confirmedBlockTimestamp >= deadline`)
  - `useVaultConstants()` → `{ constants: VaultConstants, isLoading: boolean }`
  - `useVaultOverview()` → `{ totalEscrows: bigint, escrows: EscrowSummary[], discoveredTokens: TokenMeta[], totalsByToken: TokenTotals[], isLoading: boolean, isError: boolean, error: unknown, refetch: () => void }` (batches `getEscrow` multicalls in chunks of 25; auto-discovers every token referenced by existing escrows + ETH)
  - `useEscrowDetail(escrowId: bigint | null)` → `{ escrow, milestones, tokenMeta, resolvedOutcomes, events, eventsUnavailable, isLoading, isError, notFound, refetch }` (best-effort `getLogs` from `deployBlock: 73052090n` with safe fallback if RPC restricts log ranges)
  - `useClaimableBalances(address, extraTokens[])` → `{ items: ClaimableTokenItem[], hasAnyClaimable: boolean, isLoading: boolean, refetch }`
  - `useTokenMetadata(tokenAddress, ownerAddress?)` → `{ meta: TokenMeta | null, isValidContract: boolean, balance?: bigint, allowance?: bigint, isLoading: boolean, error: string | null, refetch }`
  - `useVaultWrite()` → `{ executeWrite(opts): Promise<{ hash: Hex, receipt: TransactionReceipt } | null>, isPending: boolean }` with full toast lifecycle (`Confirm in Wallet` → `Pending on Base Sepolia (View Tx ↗)` → `Confirmed` / decoded plain-English error) and automatic React Query invalidation
  - `ToastProvider`, `useToast()` (with `aria-live="polite"` viewport)

- [ ] **Step 1: Implement `ToastProvider` and `useChainClock`**
- [ ] **Step 2: Implement read hooks (`useVaultConstants`, `useVaultOverview`, `useTokenMetadata`, `useClaimableBalances`, `useEscrowDetail`)**
  Note: Read-only via `usePublicClient({ chainId: VAULT_CONFIG.chainId })` so every hook works immediately with no connected wallet!
- [ ] **Step 3: Implement `useVaultWrite` wrapping `writeContractAsync` + `waitForTransactionReceipt` + `decodeVaultError` + toast lifecycle + query invalidation**
- [ ] **Step 4: Run `npm run typecheck`**
  Expected: EXIT 0.

---

### Task 4: Shared Design System Components & App Shell

**Files:**
- Create: `web/src/components/shared/AddressChip.tsx`
- Create: `web/src/components/shared/StatusBadge.tsx`
- Create: `web/src/components/shared/TokenAmount.tsx`
- Create: `web/src/components/shared/Countdown.tsx`
- Create: `web/src/components/shared/TooltipInfo.tsx`
- Create: `web/src/components/shared/ConfirmDialog.tsx`
- Create: `web/src/components/shared/EmptyState.tsx`
- Create: `web/src/components/shared/Skeleton.tsx`
- Create: `web/src/components/wallet/ConnectWalletModal.tsx`
- Create: `web/src/components/wallet/WithdrawDrawer.tsx`
- Create: `web/src/components/layout/NetworkBanner.tsx`
- Create: `web/src/components/layout/Navbar.tsx`
- Create: `web/src/components/layout/Footer.tsx`
- Create: `web/src/components/layout/AppShell.tsx`
- Test: `web/src/__tests__/components.shared.test.tsx`

**Interfaces:**
- Produces clean reusable UI components adhering strictly to `operate.md` & `craft-floor.md` (crisp hairline borders, one clear button vocabulary, keyboard focus rings, `Escape` closes drawers/modals, `tabular-nums`, semantic status pills, plain-English pull-payment copy).

- [ ] **Step 1: Build shared primitives (`AddressChip`, `StatusBadge`, `TokenAmount`, `Countdown`, `TooltipInfo`, `ConfirmDialog`, `EmptyState`, `Skeleton`)**
- [ ] **Step 2: Build wallet overlays (`ConnectWalletModal`, `WithdrawDrawer` with ETH + discovered ERC-20s + manual ERC-20 lookup input + pull-payment explanation)**
- [ ] **Step 3: Build layout shell (`NetworkBanner`, `Navbar` with Brand + Base Sepolia pill + nav links + emerald Claimable pill + theme toggle + Wallet menu + mobile drawer, `Footer`, `AppShell`)**
- [ ] **Step 4: Write & run component smoke tests (`StatusBadge`, `AddressChip`, `WithdrawDrawer` empty & populated states, `ConfirmDialog` Escape handling)**
  Run: `cd web && npm run test:run && npm run typecheck`
  Expected: PASS, zero TS errors.

---

### Task 5: Landing Page (`/#/`) & Guide Page (`/#/guide`)

**Files:**
- Create: `web/src/pages/LandingPage.tsx`
- Create: `web/src/pages/GuidePage.tsx`
- Create: `web/src/pages/NotFoundPage.tsx`

- [ ] **Step 1: Build `LandingPage` (`/#/`)**
  - Plain-English hero aimed at real clients & providers (*"Milestone payments locked in code — neither side has to trust the other first"*), primary CTA `Explore Live Vault` (`/#/dashboard`), secondary CTA `Create an Escrow` (`/#/create`), live verified contract stat strip (`nextEscrowId`, locked ETH / tokens, Escrow `#0` proof link).
  - 4-step visual lifecycle strip (Create → Accept → Fund → Submit, Approve & Withdraw) showing who acts at each step.
  - 3-column Role Protection section (Clients, Providers, Arbiters).
  - Core Safety Guarantees strip (Pull-over-push withdrawals, Bounded timeouts, Work-aware stale dispute fallback, Exact zero-dust splits, Verified Base Sepolia contract).
- [ ] **Step 2: Build `GuidePage` (`/#/guide`)**
  - Readable `65–75ch` layout with crisp HTML/SVG Escrow + Milestone lifecycle state-machine diagrams (theme-aware light/dark).
  - Plain-English FAQ/accordion answering every question a first-time client, provider, or arbiter has (explicit acceptance, pull payments, delivery timeout refunds, review timeout claims, disputes, stale-dispute fallback, fee-on-transfer rejection, deliverable hashing vs. local labels).
- [ ] **Step 3: Build `NotFoundPage`**
- [ ] **Step 4: Verify `npm run typecheck`**

---

### Task 6: Vault Dashboard (`/#/dashboard`) & Create Escrow (`/#/create`)

**Files:**
- Create: `web/src/components/escrow/InvitePanel.tsx`
- Create: `web/src/pages/DashboardPage.tsx`
- Create: `web/src/pages/CreateEscrowPage.tsx`

- [ ] **Step 1: Build `InvitePanel`**
  - Renders "Copy escrow link", "Copy Provider invite", and "Copy Arbiter invite" buttons with instant copied feedback and live message preview.
- [ ] **Step 2: Build `DashboardPage` (`/#/dashboard`)**
  - Header + `Jump to Escrow #ID` input (validates non-negative integer) + `+ New Escrow` CTA.
  - Conditional pull-payment banner when `hasAnyClaimable` is true → opens `WithdrawDrawer`.
  - Stat strip: `Total Escrows`, `Total Locked` (ETH + discovered ERC-20 breakdown), `Total Claimable` (ETH + discovered ERC-20 breakdown).
  - `All Escrows` / `My Escrows` tabs, status filter pills, role filter inside `My Escrows`, paginated desktop table (`ID` + local title subtitle, `Your Role`, `Asset & Total`, `Progress`, `Status`, `View →`) and responsive mobile card list.
  - Skeleton loading, RPC error + Retry banner, and teaching empty states.
- [ ] **Step 3: Build `CreateEscrowPage` (`/#/create`)**
  - Two-column layout: Form (left) + sticky Live Summary Receipt (right).
  - Optional local escrow title (`Saved on this device only`).
  - Parties: read-only Client, Provider, Arbiter with real-time `0x0` / invalid / duplicate-role validation.
  - Asset: `Native ETH` | `USDC (Base Sepolia)` | `Custom ERC-20` with on-chain bytecode + `symbol()` / `decimals()` check and fee-on-transfer warning.
  - Windows: Review Window presets (`1d`, `3d`, `7d`, `14d`) & Arbitration Window presets (`3d`, `7d`, `14d` — NO 1d preset!) + custom input validated against on-chain `MIN_*`/`MAX_*`.
  - Dynamic Milestone Builder (`1..MAX_MILESTONES`): optional local label, decimal-safe Amount, Delivery Window (`1d`, `7d`, `14d`, `30d` + custom), add/duplicate/remove rows.
  - On confirmation: extracts `escrowId` from `EscrowCreated` event log, persists local escrow/milestone labels under that ID, and displays success panel with `Go to Escrow #ID` + `InvitePanel`.
- [ ] **Step 4: Run `npm run typecheck`**

---

### Task 7: Escrow Detail Workspace (`/#/escrow/:id`) & Action Modals

**Files:**
- Create: `web/src/components/escrow/LifecycleStepper.tsx`
- Create: `web/src/components/escrow/SubmitDeliverableModal.tsx`
- Create: `web/src/components/escrow/ResolveDisputeModal.tsx`
- Create: `web/src/components/escrow/MilestoneCard.tsx`
- Create: `web/src/components/escrow/EscrowEventLog.tsx`
- Create: `web/src/pages/EscrowDetailPage.tsx`
- Create: `web/src/App.tsx`
- Create: `web/src/main.tsx`
- Test: `web/src/__tests__/escrow.modals.test.tsx`

- [ ] **Step 1: Build `LifecycleStepper` & `EscrowEventLog`**
- [ ] **Step 2: Build `SubmitDeliverableModal`**
  - Two tabs: `Hash URL / Text` (live `keccak256(toBytes(trimmed))` preview + warns only the hash goes on-chain, optionally saves reference locally) and `Raw bytes32 Hash` (validates 66-char hex & rejects zero hash).
- [ ] **Step 3: Build `ResolveDisputeModal`**
  - Zero-dust slider (`0–100%` in 0.5% steps = 50 bps) + exact token numeric input for Provider share + quick presets (`0% Full Client`, `50 / 50`, `100% Full Provider`).
  - Displays live `Provider receives`, `Client receives`, and verifies `provider + client === milestone.amount` with exact base units shown if odd wei occurs.
- [ ] **Step 4: Build `MilestoneCard`**
  - Shows index, editable local name/note (device-only), amount, enriched `StatusBadge`, live chain-synced `Countdown` (calling `onExpired` to trigger immediate refetch!), deliverable hash copy chip + safely rendered local reference (`isSafeHttpUrl` guarded), plain-English status explainer, and exact role/time-aware actions from `actionMatrix.ts`.
  - High-impact confirmations on `Raise Dispute` and `Claim Stale Dispute` (showing exact `0% / 100%` or `50% / 50%` odd-wei preview).
- [ ] **Step 5: Build `EscrowDetailPage` (`/#/escrow/:id`)**
  - Handles invalid/non-existent IDs gracefully.
  - Header with editable local title, remaining locked balance progress bar, `InvitePanel` popover/modal, and Blockscout link.
  - Read-only notice for unconnected / spectators.
  - `Created` / `Accepted` Escrow-level action card including Provider consent checklist and **exact 2-step ERC-20 `Approve → Fund`** flow (exact `totalAmount` approval, checks wallet token balance + allowance, re-checks immediately after approval tx confirms).
- [ ] **Step 6: Wire `App.tsx` (Providers: `WagmiProvider`, `QueryClientProvider`, `ToastProvider`, `HashRouter`, all routes) and `main.tsx`**
- [ ] **Step 7: Write & run modal component tests (`SubmitDeliverableModal` live hash & raw toggle, `ResolveDisputeModal` slider/input zero-dust sync)**
  Run: `cd web && npm run test:run && npm run typecheck && npm run build`
  Expected: All tests PASS, zero TS errors, clean `web/dist` production build.

---

### Task 8: Full QA Audit, Browser Visual Verification & Polish Pass

- [ ] **Step 1: Verify `web/dist` works cleanly with `base: './'` and zero missing assets**
- [ ] **Step 2: Run live visual/functional QA with `browser` subagent** (if localhost preview runs cleanly; note live Base Sepolia RPC access in sandbox vs. browser) across desktop (`1440px`) and mobile (`390px`) in BOTH Light and Dark themes:
  - `/#/` Landing Page
  - `/#/dashboard` Vault Dashboard (check live Escrow `#0` if reachable, else error/retry state)
  - `/#/create` Create Escrow (check validation, presets — confirm NO 1-day arbitration preset!)
  - `/#/escrow/0` Escrow Detail
  - `/#/guide` Guide Page
  - Withdraw Drawer open state
- [ ] **Step 3: Check console errors, contrast, horizontal overflow, keyboard tabbing, `impeccable` craft-floor polish**
- [ ] **Step 4: Fix any visual or UX defects found, then re-run `npm run test:run && npm run typecheck && npm run build` and re-verify fixed screens**
- [ ] **Step 5: Summarize final verification results & exact commands for the user (noting git commit deferred if sandbox blocks `.git/index.lock`)**
