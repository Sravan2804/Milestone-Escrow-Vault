# Milestone Escrow Vault — Web Application Design

**Date:** 2026-12-18
**Status:** Ready for user approval (builder check passed: nothing important left)
**Target Network:** Base Sepolia (`chainId: 84532`)
**Deployed Contract:** `0x401eff4ccaa06618c159004fb12daad9e4aed1c5` (deployment block `73052090` / `0x45aafba`)
**Explorer:** `https://base-sepolia.blockscout.com`
**RPCs:** `https://sepolia.base.org` with fallback `https://base-sepolia-rpc.publicnode.com`
**App Directory:** `web/` (keeps the Foundry smart-contract root untouched)

---

## 1. Intent & Why

Build a production-minded, zero-backend web application for the deployed **Milestone Escrow Vault** smart contract on Base Sepolia. The app is designed to be shipped for **real clients, providers, and arbiters**—not just portfolio visitors—so every concept (explicit acceptance, locked milestones, review windows, disputes, stale-dispute fallbacks, and pull-over-push withdrawals) must be immediately understandable in plain English, safe to execute, and impossible to misuse accidentally.

Read-only inspection works without connecting a wallet so anyone landing on the site can understand the protocol and verify live on-chain escrows (including Escrow `#0`).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- Let first-time clients, providers, and arbiters understand how the vault works and complete the full escrow lifecycle without hitting avoidable contract reverts.
- Provide read-only live on-chain access immediately with no wallet, backend, or database required.
- Support both native ETH (`address(0)`) and standard ERC-20 tokens (with a Base Sepolia USDC preset plus arbitrary ERC-20 lookup and auto-discovery across existing escrows).
- Match the exact deployed ABI and struct layouts from `out/MilestoneEscrowVault.sol/MilestoneEscrowVault.json` (fixing mismatches present in the original UI spec).
- Deliver high-craft, accessible light-first UI (Warm Clearinghouse) with a Dark Slate institutional theme toggle, full responsive behavior, and decoded plain-English contract errors.
- Pass strict QA: unit/component tests for all contract-adjacent logic, TypeScript strict check, production build, and visual/browser verification in both themes at desktop and mobile viewports.

### Non-Goals
- Multi-chain support or chain selector (hardcoded to Base Sepolia `84532`).
- Backend server, indexer database, email/push notifications, or off-chain file hosting.
- WalletConnect / Reown relay integration (requires external Project ID; injected wallets only).
- Smart-contract modifications or redeployments.
- Fee-on-transfer, rebasing, or ERC-777 token workarounds (the contract intentionally rejects fee-on-transfer tokens at funding time).

### Anti-Goals (Failure even if code compiles)
- Showing buttons that revert when clicked (wrong role, wrong status, expired/unreached deadline, invalid ERC-20 allowance, zero deliverable hash, duplicate role, invalid window).
- Using `Date.now()` blindly without syncing to chain block timestamp (causes off-by-minutes countdown errors and premature/late action availability).
- Using floating-point arithmetic for token amounts or arbitration splits (causes wei dust or overflow).
- Using the mismatched ABI from `milestone_escrow_vault_ui_spec.md` instead of the compiled Foundry artifact.
- Leaving jargon unexplained (e.g., "pull-over-push", "bytes32 deliverable hash", "stale dispute fallback", "fee-on-transfer") without plain-English copy right where the user needs it.
- Hiding critical user outcomes (e.g., failing to tell a client that a refunded milestone goes to their withdrawable balance instead of back to their wallet automatically, or failing to tell a provider that local labels are device-only).

---

## 3. Constraints & Decisions Agreed With User

1. **Routing & Hosting:** Hash routing (`react-router-dom` `HashRouter`) so static deploys work identically on GitHub Pages and Vercel without server rewrite configs (`/#/`, `/#/dashboard`, `/#/create`, `/#/escrow/:id`, `/#/guide`).
2. **Entry Experience:** Dedicated landing page at `/#/` introducing the product to new clients and providers, with a separate live explorer dashboard at `/#/dashboard`.
3. **Theme:** Warm light clearinghouse default with a persistent light/dark toggle (`localStorage` + `prefers-color-scheme` fallback); dark mode uses the clean slate institutional palette from the UI spec (`#0B0E14` background, `#131822` surfaces, `#1F2937` borders).
4. **Human-Readable Metadata (Zero-Backend):** Pure on-chain state plus **optional browser-local labels & notes** saved in `localStorage` (for escrow titles, milestone names, and original deliverable reference strings). Always visibly labeled *"Saved on this device only — not stored on-chain."*
5. **Wallets:** Injected wallets via `wagmi` `injected()` connector (MetaMask, Rabby, Coinbase Browser Extension, etc.) — zero external API keys needed. Single chain: Base Sepolia (`84532`).
6. **Tokens:** Native ETH (`0x0000000000000000000000000000000000000000`) + Base Sepolia USDC preset (`0x036CbD53842c5426634e7929541eC2318f3dCF7e`) + custom ERC-20 address input. Automatically discover every ERC-20 token referenced by on-chain escrows for Dashboard stats and Withdraw Drawer scanning, plus allow manual token lookup inside the Withdraw Drawer.
7. **Guided Onboarding:** Dedicated `/#/guide` route linked from the navbar and landing page, plus concise inline tooltips and plain-English helper copy inside forms, status panels, and confirmation dialogs.
8. **Party Coordination:** After creating an escrow (and on `/#/escrow/:id`), provide both a **"Copy escrow link"** button and a **"Copy invite message"** button (tailored text for Provider or Arbiter with the exact hash URL, escrow ID, role, total amount, and required next step).

---

## 4. Contract Ground Truth (ABI Corrections vs. Original Spec)

The frontend **must** bundle a copy of the compiled ABI extracted from `out/MilestoneEscrowVault.sol/MilestoneEscrowVault.json` into `web/src/contracts/milestoneEscrowVaultAbi.ts` (because `out/` is gitignored and unavailable in CI/static builds). A small npm script `npm run sync-abi` (optional convenience) keeps it reproducible from `../out/`.

Critical discrepancies corrected from `milestone_escrow_vault_ui_spec.md`:

| Item | Original UI Spec (Wrong) | Deployed Contract (Actual) |
| :--- | :--- | :--- |
| `Escrow` struct | 11 fields, `uint16` counts, no `remainingBalance` | 12 fields: `(client, reviewWindow, status, milestoneCount uint8, settledCount uint8, provider, arbitrationWindow, arbiter, token, fundedAt, totalAmount, remainingBalance)` |
| `Milestone` struct | `submittedAt`, `disputedAt`, `disputedAfterSubmit` | 5 fields: `(amount, status, statusChangedAt, deliveryWindow, deliverableHash)` |
| `EscrowStatus` enum | 5 values | `0=Created, 1=Accepted, 2=Funded, 3=Completed, 4=Cancelled` |
| `MilestoneStatus` enum | Implicit | `0=Pending, 1=Submitted, 2=Approved, 3=TimedOut, 4=Disputed, 5=Resolved` |
| `MAX_MILESTONES` | Unspecified | `20` (read from contract constant with fallback `20`) |
| `MIN_ARBITRATION_WINDOW` | Spec suggested `1 Day` preset | `3 days` (`259200s`) — offering a `1 Day` preset would revert! |
| `claimStaleDispute` rule | Used `disputedAfterSubmit` | Uses `milestone.deliverableHash == bytes32(0) ? 0 : amount / 2`; client receives `amount - providerAmount` |
| `raiseDispute` caller rule | Unspecified | If `Pending`: only `provider` before `fundedAt + deliveryWindow`. If `Submitted`: only `client` before `statusChangedAt + reviewWindow`. |
| `Resolved` status origin | Single label | Used by `refundExpiredMilestone`, `resolveDispute`, and `claimStaleDispute`. App queries event logs best-effort on `/#/escrow/:id` to enrich the outcome label (with graceful fallback to plain `"Resolved"`). |

Constants read from chain (with exact contract fallbacks):
- `MAX_MILESTONES = 20`
- `MIN_DELIVERY_WINDOW = 1 day`, `MAX_DELIVERY_WINDOW = 180 days`
- `MIN_REVIEW_WINDOW = 1 day`, `MAX_REVIEW_WINDOW = 30 days`
- `MIN_ARBITRATION_WINDOW = 3 days`, `MAX_ARBITRATION_WINDOW = 30 days`

---

## 5. Approaches Considered

| Approach | Summary | Tradeoffs | Decision |
| :--- | :--- | :--- | :--- |
| **A. Dedicated Landing + Dashboard + Workspace + Guide in `web/` (Vite + React + TS + Tailwind + wagmi v2/viem v2)** | Standalone static SPA inside `web/` sharing no build tooling with Foundry. HashRouter for universal static deploys. Direct `viem` multicalls + best-effort event enrichment. | Slightly more files than a single-page widget, clean separation from Foundry, zero backend ops, ideal UX for new users. | **Picked (user approved)** |
| **B. Next.js App Router** | SSR framework with file-based routing. | Unnecessary runtime/rewrite complexity for a pure client-side Web3 app targeting both GitHub Pages and Vercel static hosting. | Rejected |
| **C. Single-route Dashboard only** | Minimal tabs on `/`. | Harder for first-time clients/providers to learn how the escrow protects them before connecting a wallet. | Rejected by user (chose dedicated landing page + `/guide`) |

---

## 6. Architecture & Technical Stack

### Directory Structure (`web/`)
```text
web/
  index.html
  package.json
  tsconfig.json
  vite.config.ts
  vitest.config.ts
  src/
    main.tsx
    App.tsx                        # Providers + HashRouter + routes
    index.css                      # Tailwind v4 + semantic CSS variables (light/dark)
    contracts/
      config.ts                    # Chain ID, RPC, Blockscout, vault addr, USDC preset, fallbacks
      milestoneEscrowVaultAbi.ts   # Exact compiled ABI from Foundry output (typed `as const`)
      erc20Abi.ts                  # Minimal ERC-20 ABI (symbol, decimals, balanceOf, allowance, approve)
      types.ts                     # Clean TS domain types & enum maps
      errors.ts                    # All 24 custom errors + wallet/RPC error plain-English decoder
    lib/
      wagmi.ts                     # Base Sepolia config, injected connector, publicNode fallback transport
      format.ts                    # Address truncation, bigint token formatting/parsing, durations, countdowns
      hash.ts                      # deliverable keccak256 helper + strict bytes32 validator
      actionMatrix.ts              # Pure role + status + chainTime action eligibility engine
      validation.ts                # Create escrow & split math validation (zero-dust bigint)
      localLabels.ts               # Safe localStorage adapter for device-local escrow/milestone names & notes
      invite.ts                    # Shareable URL + tailored invite copy generator
      theme.ts                     # Light/dark theme state & persistence
    hooks/
      useChainClock.ts             # Syncs Base Sepolia block.timestamp offset & ticks every 1s
      useVaultConstants.ts         # Reads MIN/MAX windows & MAX_MILESTONES via multicall
      useVaultOverview.ts          # Loads nextEscrowId, all escrows, discovered tokens, totals
      useEscrowDetail.ts           # Loads single escrow, milestones, token meta, best-effort event history
      useClaimableBalances.ts      # Reads user's claimable balances across ETH + discovered + custom tokens
      useTokenMetadata.ts          # Fetches bytecode check + symbol/decimals/balance/allowance for ERC-20
      useVaultWrite.ts             # Unified writeContract + receipt wait + toast lifecycle + auto-refetch
    components/
      layout/
        Navbar.tsx                 # Brand, nav links, Base Sepolia pill, Claimable pill, theme toggle, Wallet
        Footer.tsx                 # Contract link, Blockscout link, disclaimer (testnet / non-custodial)
        NetworkBanner.tsx          # Wrong-network warning with 1-click Switch to Base Sepolia
      shared/
        AddressChip.tsx            # Truncated mono address + copy button + Blockscout link + optional [YOU]
        StatusBadge.tsx            # Escrow & Milestone semantic badges with dot + crisp label
        TokenAmount.tsx            # Formatted tabular-nums amount + exact base unit tooltip on hover
        Countdown.tsx              # Chain-synced live timer with warning/expired states
        TooltipInfo.tsx            # Accessible keyboard/click info popover explaining plain-English terms
        ConfirmDialog.tsx          # Accessible native/portal dialog for high-impact actions
        EmptyState.tsx             # Teaching empty states
        Skeleton.tsx               # Content-shaped loading skeletons
        ToastViewport.tsx          # aria-live transaction lifecycle toasts
      wallet/
        ConnectWalletModal.tsx     # Lists detected injected wallets + helpful install links if none
        WithdrawDrawer.tsx         # Slide-over listing all claimable tokens + manual token check + withdraw
      escrow/
        LifecycleStepper.tsx       # Created → Accepted → Funded → Completed (or Cancelled)
        MilestoneCard.tsx          # Status, countdown, hash, local label editor, role/time actions
        SubmitDeliverableModal.tsx # URL/CID/text -> live keccak256 preview OR raw bytes32 input
        ResolveDisputeModal.tsx    # Zero-dust slider + exact token input + presets
        InvitePanel.tsx            # Copy link + copy Provider / Arbiter invite messages
        EscrowEventLog.tsx         # Compact on-chain timeline from best-effort event logs
    pages/
      LandingPage.tsx              # /#/
      DashboardPage.tsx            # /#/dashboard
      CreateEscrowPage.tsx         # /#/create
      EscrowDetailPage.tsx         # /#/escrow/:id
      GuidePage.tsx                # /#/guide
      NotFoundPage.tsx             # Clean fallback with links back to Dashboard / Home
    __tests__/                     # Vitest unit & component tests
```

### Dependencies (minimal & deliberate)
- Runtime: `react`, `react-dom`, `react-router-dom`, `wagmi`, `viem`, `@tanstack/react-query`, `lucide-react`
- Styling: `tailwindcss`, `@tailwindcss/vite`
- Tooling/Tests: `typescript`, `vite`, `@vitejs/plugin-react`, `vitest`, `@testing-library/react`, `@testing-library/jest-dom`, `@testing-library/user-event`, `jsdom`
- Typography: Google Fonts (`Inter` + `JetBrains Mono`) with clean system sans/mono fallbacks.

### Design Tokens (Warm Light Clearinghouse + Dark Slate Toggle)

| Token | Light Mode (Default) | Dark Mode (Institutional Slate) |
| :--- | :--- | :--- |
| `--bg-canvas` | `#F6F7F9` | `#0B0E14` |
| `--bg-surface` | `#FFFFFF` | `#131822` |
| `--bg-subtle` | `#EEF1F5` | `#1A2230` |
| `--border-default` | `#DDE2EA` | `#1F2937` |
| `--border-strong` | `#C3CCD9` | `#334155` |
| `--text-primary` | `#0F172A` | `#F1F5F9` |
| `--text-secondary` | `#475569` | `#94A3B8` |
| `--text-muted` | `#64748B` | `#64748B` |
| `--accent` | `#1D4ED8` (hover `#1E40AF`) | `#2563EB` (hover `#3B82F6`) |
| `--accent-soft` | `#EFF6FF` | `#172554` |
| `--status-created` | Slate `#475569` / `#F1F5F9` | `#94A3B8` / `#1E293B` |
| `--status-accepted` | Indigo `#4338CA` / `#EEF2FF` | `#A5B4FC` / `#1E1B4B` |
| `--status-funded` | Blue `#1D4ED8` / `#EFF6FF` | `#60A5FA` / `#172554` |
| `--status-submitted` | Amber `#B45309` / `#FFFBEB` | `#FBBF24` / `#451A03` |
| `--status-disputed` | Red `#B91C1C` / `#FEF2F2` | `#F87171` / `#450A0A` |
| `--status-settled` | Emerald `#047857` / `#ECFDF5` | `#34D399` / `#022C22` |
| `--status-cancelled` | Neutral `#52525B` / `#F4F4F5` | `#9CA3AF` / `#1F2937` |

Typography rules:
- Fixed `rem` scale for Operate surfaces (`Dashboard`, `Create`, `Escrow Detail`); clear typographic hierarchy on `Landing` and `Guide` (`65–75ch` prose measure).
- `font-variant-numeric: tabular-nums` on every financial figure, counter, table ID, and countdown.
- `JetBrains Mono` strictly for addresses, tx hashes, deliverable hashes, amounts in numeric slots, and countdowns.

---

## 7. Detailed View & UX Specifications

### Global Navigation (`Navbar`)
- Left: Brand mark + `Milestone Escrow Vault` (links to `/#/`) + subtle `Base Sepolia` pill (turns amber with 1-click **Switch network** trigger when connected to wrong chain).
- Center links: `Dashboard`, `Create`, `Guide`.
- Right: Conditional emerald **Claimable** pill (opens `WithdrawDrawer` whenever connected user has any claimable balance > 0 across any token), Light/Dark toggle button (accessible label), and **Connect Wallet** / connected address pill (clicking opens small account menu with Copy Address, View on Blockscout, Withdraw Drawer, Disconnect).
- Mobile (`< md`): Clean collapsible drawer menu while keeping wallet status & claimable pill immediately accessible.

### View 1: Landing Page (`/#/`)
Purpose: Explain the vault clearly to a **brand-new client or provider** in under 30 seconds before asking them to connect a wallet.
- Hero: Plain-English value proposition (*"Milestone payments locked in code — neither side has to trust the other first"*), concise subheadline explaining the 3-party model, primary CTA **`Explore Live Vault`** (`/#/dashboard`), secondary CTA **`Create an Escrow`** (`/#/create`), and compact live proof chip showing verified contract address + live on-chain stats (`X ETH locked`, `Y escrows created`).
- **Interactive 4-Step Flow Strip** (Client creates → Provider accepts → Client funds → Submit, approve, & withdraw) with clear icons and plain-English descriptions of *who clicks what* and *why it protects both sides*.
- **Role Protection Grid** (3 crisp cards): *For Clients*, *For Providers*, *For Arbiters* — each explaining their exact protections (e.g., refund if undelivered, auto-claim if client ghosts review window, bounded arbitration with zero permanent lockup).
- **Safety Guarantees Section:** Pull-over-push withdrawals, exact deadline clocks, work-aware stale dispute fallback, non-custodial Base Sepolia contract link + Escrow `#0` live proof link.
- **Footer CTA:** Direct links to Dashboard, Create Escrow, Guide, and Blockscout verified contract.

### View 2: Vault Dashboard (`/#/dashboard`)
- **Header + Actions:** Title, compact Base Sepolia badge, `Jump to Escrow #ID` numeric input + Go button, and primary `+ New Escrow` button.
- **Pull-Payment Banner (conditional):** Shown whenever connected wallet has claimable funds across any token: *"You have [X ETH / Y USDC] ready to withdraw from your vault balance."* → `[Withdraw Now]`.
- **Stat Strip:**
  - `Total Escrows` (`nextEscrowId`)
  - `Locked by Asset` (ETH always shown; any ERC-20 discovered in existing escrows displayed alongside or in a compact chip list so nothing is hidden)
  - `Ready to Withdraw (All Users)` (same per-asset breakdown)
  - Note: RPC error banner with **Retry** button if reads fail; skeleton placeholders while loading.
- **Explorer Controls:**
  - Tabs: `All Escrows` (default for unconnected visitors) and `My Escrows` (filters where connected wallet is `client`, `provider`, or `arbiter`; if unconnected, shows clear prompt to connect wallet to filter personal escrows).
  - Status filter pills (`All`, `Created`, `Accepted`, `Funded`, `Completed`, `Cancelled`) + optional role filter in `My Escrows`.
- **Escrow Table (desktop) / Card List (mobile):**
  - Columns: `ID` (plus optional local label subtitle), `Your Role` (`Client` / `Provider` / `Arbiter` / `Spectator`), `Asset & Total`, `Progress` (visual thin bar + `settledCount / milestoneCount`), `Status`, `Action` (`View →`).
  - Clear teaching empty states (e.g., if `My Escrows` has 0 rows: explains both creating as a Client and accepting as a Provider).
  - Safe cap/pagination: batch multicall loading cleanly (e.g., chunks of 25 escrows; paginate table if `nextEscrowId` grows large so the browser stays snappy).

### View 3: Create Escrow (`/#/create`)
Two-column layout: **Structured Form (left) + Live Summary Receipt (right, sticky on desktop)**.
If wallet is disconnected, the form remains viewable/fillable as a preview with a clear inline prompt to connect a wallet to create; if connected to the wrong chain, CTA becomes **Switch to Base Sepolia**.
- **Optional Escrow Name (local only):** e.g., *"Website Redesign — Phase 1"* with subtle badge *"Saved in this browser only"*.
- **Section 1 — Parties:**
  - `Client` (connected wallet, read-only, or placeholder when disconnected)
  - `Provider` address + `Arbiter` address
  - Inline validation rejecting empty, malformed, `0x0`, and any duplicate across Client/Provider/Arbiter (with clear message explaining *why* all 3 roles must be distinct).
- **Section 2 — Asset:**
  - Segmented control: `Native ETH` | `USDC (Base Sepolia)` | `Custom ERC-20`
  - For ERC-20: verifies on-chain bytecode (`getBytecode`), reads `symbol()`, `decimals()`, and connected wallet balance. Clear inline warning: *"Standard ERC-20 only — transfers that deliver less or more than the exact amount (such as fee-on-transfer tokens) are rejected when funding. Rebasing tokens are unsupported and are not detected if the initial transfer delivers the exact amount."*
- **Section 3 — Time Windows:**
  - `Review Window` (time client has to inspect submitted work before provider can auto-claim): presets `1 Day`, `3 Days`, `7 Days`, `14 Days` + custom numeric input (days/hours) validated against on-chain `MIN_REVIEW_WINDOW` / `MAX_REVIEW_WINDOW` (1–30 days).
  - `Arbitration Window` (time arbiter has to resolve a dispute before stale-dispute fallback unlocks): presets **`3 Days`, `7 Days`, `14 Days`** (NO 1-day preset!) + custom input validated against on-chain `MIN_ARBITRATION_WINDOW` / `MAX_ARBITRATION_WINDOW` (3–30 days).
- **Section 4 — Milestones (1 to `MAX_MILESTONES = 20`):**
  - Dynamic rows with: optional local label (device-only), `Amount` (in asset units, decimal-validated against token `decimals()`), `Delivery Window` (presets `1d`, `7d`, `14d`, `30d` + custom validated against 1–180 days).
  - Add / remove / duplicate row buttons; clear counter `X / 20 milestones`.
  - Validates every amount > 0 and cumulative sum fits `uint128`.
- **Right Sticky Receipt:**
  - Total amount (`bigint` exact), milestone count, asset badge, role preview, window summary, plain-English reminder: *"Creating does NOT lock funds yet. Your Provider must accept first, then you fund the escrow."*
  - Wallet balance hint (friendly note, not blocking creation since funding happens after acceptance).
  - Primary CTA: **`Create Escrow`** → upon confirmation, reads created `escrowId` from `EscrowCreated` log (falling back cleanly to receipt link / Dashboard if needed), saves any local labels under that `escrowId`, and presents the **Escrow Created Success Panel** with **"Go to Escrow #ID"** and **`InvitePanel`** (Copy link + Copy Provider invite message + Copy Arbiter invite message).

### View 4: Escrow Detail Workspace (`/#/escrow/:id`)
- **Invalid/Missing ID handling:** Friendly state when `:id` is non-numeric or `>= nextEscrowId` (decodes `EscrowNotFound`), with quick links to Dashboard or Escrow `#0`.
- **Header:** Back link to Dashboard, `Escrow #ID` + editable local title (device-only), `StatusBadge`, Total Amount, Remaining Locked Amount progress bar (when `Funded`/`Completed`), `InvitePanel` button (Share / Invite), and `View on Blockscout ↗`.
- **Read-Only Banner:** Shown calmly if wallet is disconnected or is a Spectator (not Client/Provider/Arbiter).
- **Lifecycle Stepper:** `Created` → `Accepted` → `Funded` → `Completed` (or `Cancelled` branch when cancelled). Shows plain-English **"What happens next"** one-liner tailored to the connected user's role!
- **Parties & Terms Strip:** Client, Provider, Arbiter `AddressChip`s with `[YOU]` badge on the matching wallet role; Review Window, Arbitration Window, Funded timestamp, and Token info.
- **Escrow-Level Action Card (conditional):**
  - `Created` + Client → `Cancel Escrow` (danger outline with confirm dialog)
  - `Created` + Provider → Consent summary checklist + `Accept Escrow` (primary)
  - `Accepted` + Client → Balance check + **2-Step ERC-20 Approve → Fund** (or direct ETH payable `Fund Escrow`) + `Cancel Escrow` (danger outline with confirm dialog)
- **Milestones List:** Each `MilestoneCard` displays:
  - Index, optional editable local name + note (device-only), Amount, `StatusBadge` (enriched with event-log outcome when `Resolved`, e.g., *Refunded to Client*, *Dispute Resolved (60% / 40%)*, *Stale Dispute Settled*)
  - Live chain-synced `Countdown` (Delivery deadline while `Pending`, Review deadline while `Submitted`, Arbitration deadline while `Disputed`) with exact date/time tooltip
  - Deliverable hash (with Copy button + optional locally-saved original reference string if present)
  - Role- and time-aware actions from Section 8 matrix
  - Concise helper explaining *why* a button appears (or, for parties waiting on the other side, when the next timeout unlocks!)
- **Activity Timeline (`EscrowEventLog`):** Best-effort query of contract events filtered by `escrowId` showing timestamp/block, action label, actor, and Blockscout tx link (fails gracefully with a clean message pointing to Blockscout if the public RPC refuses log range queries).

### View 5: Guide Page (`/#/guide`)
Clean prose layout (`65–75ch` measure) designed for real first-time clients, providers, and arbiters:
- Quick overview of how an escrow protects everyone (no middleman custody).
- Visual state-machine flow (HTML/SVG diagram matching light/dark theme — escrows + milestones).
- Plain-English FAQ & glossary:
  - Why must the Provider accept before funding?
  - What is a pull-over-push withdrawal (and why aren't funds sent straight to my wallet)?
  - What happens if a Provider doesn't deliver on time?
  - What happens if a Client ignores submitted work?
  - How do Disputes & Arbitration work?
  - What happens if an Arbiter disappears (work-aware stale dispute fallback)?
  - Why are fee-on-transfer tokens rejected?
  - What is a `bytes32` deliverable hash and what gets stored on-chain vs. locally?
- Verified Base Sepolia contract reference & safety notes (testnet disclaimer, silence-only liveness tradeoff).

### Global Component: `WithdrawDrawer`
- Slide-over panel (ESC closes, backdrop click closes, focus managed, keyboard accessible).
- Brief 1-line explanation of pull payments (*"Completed payouts, refunds, and dispute splits wait safely here until you withdraw them."*).
- Lists **Native ETH** + every **ERC-20 token** discovered across escrows where `claimableBalances[user][token] > 0` (plus shows ETH row at `0` calmly so empty state makes sense).
- **"Check another token"** input allowing users to paste any ERC-20 address to check/withdraw even if it wasn't discovered automatically.
- Per-token `[Withdraw]` button calling `withdraw(token)` with transaction status feedback and Blockscout tx link.

---

## 8. Exact Role & Time-Aware Action Matrix

All checks evaluate against **`chainNow`** (synced Base Sepolia `block.timestamp` + elapsed local time), never raw unadjusted `Date.now()`:

| Scope & Status | Connected Role | Time Condition | Visible Action(s) & Key UX |
| :--- | :--- | :--- | :--- |
| **Escrow: `Created`** | Client | Any | `Cancel Escrow` (confirm dialog) |
| **Escrow: `Created`** | Provider | Any | `Accept Escrow` (consent summary) |
| **Escrow: `Accepted`** | Client | Any | `Fund Escrow` (ETH payable OR ERC-20 exact `Approve → Fund` 2-step) + `Cancel Escrow` (confirm dialog) |
| **Milestone: `Pending`** (`Funded`) | Provider | `chainNow < fundedAt + deliveryWindow` | `Submit Deliverable` (opens `SubmitDeliverableModal` with live `keccak256`) + `Raise Dispute` (ghost/outline with confirm explaining consequences) |
| **Milestone: `Pending`** (`Funded`) | Client | `chainNow < fundedAt + deliveryWindow` | Status readout: *"Waiting for delivery (refund unlocks in …)"* |
| **Milestone: `Pending`** (`Funded`) | Client | `chainNow >= fundedAt + deliveryWindow` | `Refund Expired Milestone` (primary — notes funds go to withdrawable balance) |
| **Milestone: `Submitted`** (`Funded`) | Client | `chainNow < statusChangedAt + reviewWindow` | `Approve Milestone` (primary) + `Raise Dispute` (danger outline with confirm dialog) |
| **Milestone: `Submitted`** (`Funded`) | Client | `chainNow >= statusChangedAt + reviewWindow` | `Approve Milestone` (primary — notes review window passed so provider can now also claim) |
| **Milestone: `Submitted`** (`Funded`) | Provider | `chainNow < statusChangedAt + reviewWindow` | Status readout: *"Under client review (auto-claim unlocks in …)"* |
| **Milestone: `Submitted`** (`Funded`) | Provider | `chainNow >= statusChangedAt + reviewWindow` | `Claim Timed-Out Milestone` (primary — notes funds go to withdrawable balance) |
| **Milestone: `Disputed`** (`Funded`) | Arbiter | `chainNow < statusChangedAt + arbitrationWindow` | `Resolve Dispute` (opens `ResolveDisputeModal` zero-dust split) |
| **Milestone: `Disputed`** (`Funded`) | Client or Provider | `chainNow < statusChangedAt + arbitrationWindow` | Status readout: *"Waiting for arbiter (stale fallback unlocks in …)"* + fallback split preview |
| **Milestone: `Disputed`** (`Funded`) | Client or Provider | `chainNow >= statusChangedAt + arbitrationWindow` | `Claim Stale Dispute` (primary — previews exact `0% / 100%` or `50% / 50%` odd-wei-to-client split before signing) |
| **Any State** | Unconnected / Spectator / Wrong Role | Any | Read-only state (no mutating buttons) |

---

## 9. QA Edge Cases & Hardening Checklist

1. **Exact boundary inequality:** `<` vs `>=` matches Solidity exactly (`submitMilestone` and `raiseDispute` and `resolveDispute` require `< deadline`; `claimTimedOutMilestone`, `refundExpiredMilestone`, `claimStaleDispute` require `>= deadline`). Add a 2-second safety note or auto-refresh right after countdown reaches `0` so users never race a block boundary.
2. **Wallet switching / account switching mid-flow:** Action matrix and allowance checks react immediately to `useAccount()` address changes; confirm dialogs close or revalidate if active account changes.
3. **Wrong network:** Persistent banner + buttons cleanly swap to `Switch to Base Sepolia` instead of failing transactions on Ethereum Mainnet/etc.
4. **Custom Error Decoding:** Map all 24 errors in `IMilestoneEscrowVault.sol` plus common wallet errors (user rejected tx `4001`, insufficient funds for gas, RPC timeout) into concise human-readable messages.
5. **ERC-20 Edge Cases:**
   - Reject EOAs (`token.code.length == 0` check before creating).
   - Support 6-decimal (USDC), 8-decimal, and 18-decimal tokens dynamically via `decimals()`.
   - Prevent entering more fractional digits than `decimals()` allows.
   - Exact approval amount (not `MaxUint256`) for `approve(VAULT, escrow.totalAmount)`; re-check allowance immediately after approval tx confirms so Step 2 enables automatically.
   - Clear error copy if `FeeOnTransferNotSupported` triggers.
6. **Zero-Dust Arbitration Math:** Slider maps percentage `0..100` (in 1% or 0.5% steps, or exact token input) using `bigint` arithmetic: `providerAmount = (amount * basisPoints) / 10000n`, `clientAmount = amount - providerAmount`. Always asserts `providerAmount + clientAmount === amount`.
7. **Deliverable Hash Safety:**
   - Live `keccak256(toBytes(trimmed))` preview; rejects empty/whitespace-only strings.
   - Raw `bytes32` mode enforces `/^0x[0-9a-fA-F]{64}$/` and rejects `0x000...000`.
   - Remind users: *"Only the hash is stored on-chain. Send the actual deliverable (link/file) to the client separately too."*
   - When rendering locally saved deliverable text, never execute arbitrary schemes (`javascript:`, `data:`); show as plain copyable text and only linkify verified `https://` / `http://` URLs with `rel="noopener noreferrer"`.
8. **Odd-Wei Stale Dispute Split:** Contract computes `providerAmount = deliverableHash == 0 ? 0 : amount / 2` (integer division floors toward 0), `clientAmount = amount - providerAmount`. UI mirrors this exact `bigint` division (`amount / 2n`).
9. **LocalStorage Resilience:** Wrap all `localStorage` reads/writes in `try/catch` (private browsing / quota errors fail silently without crashing the app).
10. **Accessibility & Motion:** Keyboard focus states on all controls, `Escape` closes drawers/modals, `aria-live="polite"` toast notifications, proper `<label>` associations, contrast ≥ 4.5:1 in light and dark modes, `prefers-reduced-motion: reduce` respected.
11. **Public RPC Reliability:** Multicall batching for dashboard reads; graceful error + Retry UI; never freeze the page if `getLogs` is rate-limited or restricted by the public RPC.
12. **Zero Horizontal Overflow:** Verified at `390px` (mobile), `768px` (tablet), and `1440px` (desktop).

---

## 10. Verification & Testing Plan

1. **Automated Unit & Component Tests (`vitest`):**
   - `format.ts`: address truncation, `bigint` unit formatting/parsing (6 & 18 decimals, overflow/extra-decimal rejection), duration & countdown formatting.
   - `hash.ts`: `keccak256` output parity with `viem`, empty input rejection, raw `bytes32` validation & zero-hash rejection.
   - `validation.ts`: duplicate roles, `0x0`, window bounds (including verifying 1-day arbitration window is rejected), milestone count 1..20, `uint128` sum overflow, zero-dust arbitration split invariants (including odd wei `1`, `3`, `1000000000000000001n`).
   - `actionMatrix.ts`: exhaustive tests across every EscrowStatus × MilestoneStatus × Role × boundary timestamp (`deadline - 1`, `deadline`, `deadline + 1`).
   - `errors.ts`: decoding custom errors & user-rejected tx messages.
   - `localLabels.ts`: read/write/corrupt JSON/quota fallback.
   - `invite.ts`: hash URL & tailored provider/arbiter message generation.
   - Key component smoke tests: `ResolveDisputeModal` slider/input sync, `SubmitDeliverableModal` hash toggle, `StatusBadge` labels, `WithdrawDrawer` empty/populated states.
2. **Type Check & Production Build:** `npm run typecheck` (`tsc --noEmit`) + `npm run build` (`vite build`) clean with zero errors.
3. **Browser Visual & Functional QA:**
   - Start local Vite preview server against live Base Sepolia RPC (or verify rendered DOM + network errors cleanly if sandboxed).
   - Inspect rendered screenshots of Landing, Dashboard, Create Escrow, Escrow `#0` (or graceful state), Guide, and Withdraw Drawer at desktop (`1440px`) and mobile (`390px`) in both Light and Dark themes.
   - Check console errors, contrast, overflow, keyboard tabbing, and visual polish (`impeccable` craft floor).

---

## 11. What's Left to the Builder

- Exact SVG brand mark / logo geometry (simple geometric vault/milestone lock mark matching crisp line aesthetic).
- Subtle motion timings (150–220ms state transitions only, honoring `prefers-reduced-motion`).
- Exact pagination page size for `/#/dashboard` (sensible default: 15 or 20 rows per page).
- Internal helper decomposition and TanStack Query `staleTime` / `refetchInterval` tuning (sensible default: 15–30s background refresh on active escrow view).
- Writing `web/src/contracts/milestoneEscrowVaultAbi.ts` directly from `out/MilestoneEscrowVault.sol/MilestoneEscrowVault.json` (plus a small script or note documenting how to regenerate it if the contract ever changes).
- Vite `base: './'` so static builds work identically at root (Vercel) and subpaths (GitHub Pages).
- Using deployment block `73052090` (from `broadcast/Deploy.s.sol/84532/run-latest.json`) as the `fromBlock` baseline for best-effort event-log queries.
- Leaving existing Foundry CI workflows untouched.
