import { Link } from 'react-router-dom';
import { ArrowRight, ExternalLink } from 'lucide-react';
import { VAULT_CONFIG } from '../contracts/config';
import { explorerAddressUrl } from '../lib/format';

interface FaqItem {
  q: string;
  a: string;
}

interface FaqCategory {
  label: string;
  items: FaqItem[];
}

const FAQ_CATEGORIES: FaqCategory[] = [
  {
    label: 'Escrow & Timeouts',
    items: [
      {
        q: 'Why must the Provider accept before the Client can fund?',
        a: 'Explicit consent protects both sides. Once you create an escrow, nothing is locked yet. The provider inspects every milestone amount, delivery deadline, review window, arbitration window, and the neutral arbiter address, then clicks Accept Escrow on-chain. Only then can the client deposit funds.',
      },
      {
        q: 'What happens if a Provider misses a delivery deadline?',
        a: 'Every milestone delivery timer starts when the escrow is funded. If the provider has not submitted a deliverable hash before the exact deadline, the client can click Refund Expired Milestone. The milestone amount is credited to the client’s withdrawable balance.',
      },
      {
        q: 'What happens if a Client never reviews submitted work?',
        a: 'Once a provider submits a deliverable hash, the client’s review window starts. If the client neither approves nor raises a dispute before that timer ends, the provider can call Claim Timed-Out Milestone to receive the full milestone amount into their withdrawable balance. Note: if the client still approves right after the window ends before the provider claims, whichever transaction confirms first settles the milestone.',
      },
      {
        q: 'Can deadlines or the arbiter be changed after funding?',
        a: 'No. Every escrow parameter—client, provider, arbiter, token, review window, arbitration window, and each milestone’s amount and delivery window—is set once in createEscrow and has no on-chain edit function before or after funding. Because the provider explicitly accepts those immutable terms via acceptEscrow, neither side can shift deadlines or swap the arbiter mid-escrow. Before funding, the client can call cancelEscrow and propose a new escrow instead.',
      },
      {
        q: 'What are the exact window limits on-chain?',
        a: 'Delivery window: 1 day to 180 days per milestone. Review window: 1 day to 30 days. Arbitration window: 3 days to 30 days (minimum is 3 days—1-day arbitration windows are rejected by the contract). Maximum 20 milestones per escrow.',
      },
    ],
  },
  {
    label: 'Disputes & Security',
    items: [
      {
        q: 'Who can raise a dispute, and when?',
        a: 'While a milestone is Pending (before its delivery deadline), only the Provider can raise a dispute. While a milestone is Submitted (before its review deadline), only the Client can raise a dispute. Raising a dispute freezes the milestone and starts the arbitration window for the neutral arbiter.',
      },
      {
        q: 'What happens if the Arbiter disappears?',
        a: 'Funds can never be trapped permanently. If the arbitration window expires without a ruling, either the Client or Provider can click Claim Stale Dispute. The contract applies a deterministic work-aware fallback: if no deliverable hash was submitted, 100% goes to the Client; if a deliverable hash was submitted, it splits 50% / 50% (with any odd 1 wei rounding remainder going to the Client).',
      },
      {
        q: 'Why do payouts and refunds go to my "Withdrawable Balance" instead of straight to my wallet?',
        a: 'The vault uses pull-over-push accounting. Instead of pushing ETH or ERC-20 tokens automatically during approvals or refunds (which can fail or be blocked by a reverting receiver contract), the vault safely credits your internal balance. You withdraw whenever you choose from the Withdraw Drawer.',
      },
      {
        q: 'Can the contract owner pause, upgrade, or access locked funds?',
        a: 'No. MilestoneEscrowVault is completely immutable, non-upgradeable, and has no owner, admin role, pause switch, or emergency sweep function. Locked and claimable funds can only move through the contract’s state machine and timeout rules—no deployer or third party can freeze, redirect, or withdraw funds.',
      },
    ],
  },
  {
    label: 'Assets, Fees & Privacy',
    items: [
      {
        q: 'Does the vault or arbiter charge any fees on-chain?',
        a: 'No. The v1 contract charges zero protocol fees and takes zero on-chain arbiter cuts—100% of every settled milestone moves into withdrawable balances with zero dust (providerAmount + clientAmount equals the exact milestone amount). Any separate compensation for an arbiter is arranged off-chain.',
      },
      {
        q: 'What is a deliverable hash (bytes32) — and does my link go on-chain?',
        a: 'Only a 32-byte keccak256 cryptographic fingerprint is stored on-chain, never the URL or file itself. The app hashes your link, CID, or note right in your browser before signing. Remember to send the actual deliverable URL or file to the client directly too—the hash serves as tamper-proof timestamped evidence of what you submitted.',
      },
      {
        q: 'Are escrow titles, milestone names, and notes visible to the other party?',
        a: 'No. Because this application has zero backend or database, optional titles and notes are stored strictly in your own browser (localStorage) and clearly marked "Saved on this device only." The smart contract only stores addresses, amounts, time windows, statuses, and deliverable hashes.',
      },
      {
        q: 'How does the vault handle fee-on-transfer and rebasing ERC-20 tokens?',
        a: 'When funding an ERC-20 escrow, the contract measures the vault’s own token balance increase before and after transferFrom and reverts if received != amount. Tokens that reduce the amount arriving at the vault fail this check. However, a token that charges the sender an extra fee while still crediting the vault the exact requested amount can pass funding, and rebasing tokens may not be detected if the initial transfer delivers the exact amount. Use standard ERC-20 tokens whose balances do not change after deposit.',
      },
    ],
  },
];

export function GuidePage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <h1
        className="text-3xl font-medium"
        style={{ color: 'var(--text-primary)', letterSpacing: '-0.02em' }}
      >
        How Milestone Escrow Vault Works
      </h1>
      <p
        className="mt-3 max-w-[68ch] text-base leading-relaxed"
        style={{ color: 'var(--text-secondary)' }}
      >
        A plain-English reference for clients, providers, and neutral arbiters using the deployed
        contract on Base Sepolia.
      </p>

      {/* Lifecycle Diagrams */}
      <section className="mt-10 space-y-6">
        <h2 className="text-xl font-medium" style={{ color: 'var(--text-primary)' }}>
          Escrow lifecycle
        </h2>
        <div
          className="overflow-x-auto rounded-xl border p-5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-default)',
          }}
        >
          <svg
            viewBox="0 0 680 144"
            className="h-auto w-full min-w-[540px]"
            role="img"
            aria-label="Escrow lifecycle from Created to Accepted to Funded to Completed, with Cancelled branch before funding"
          >
            <defs>
              <marker id="arrow-escrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="var(--text-muted)" />
              </marker>
            </defs>
            {/* Main flow */}
            <rect x="10" y="16" width="120" height="40" rx="8" fill="var(--status-created-bg)" stroke="var(--status-created-dot)" strokeWidth="1.25" />
            <text x="70" y="40" textAnchor="middle" fill="var(--status-created-fg)" fontSize="13" fontWeight="600">Created</text>

            <line x1="130" y1="36" x2="180" y2="36" stroke="var(--text-muted)" strokeWidth="1.5" markerEnd="url(#arrow-escrow)" />

            <rect x="186" y="16" width="120" height="40" rx="8" fill="var(--status-accepted-bg)" stroke="var(--status-accepted-dot)" strokeWidth="1.25" />
            <text x="246" y="40" textAnchor="middle" fill="var(--status-accepted-fg)" fontSize="13" fontWeight="600">Accepted</text>

            <line x1="306" y1="36" x2="356" y2="36" stroke="var(--text-muted)" strokeWidth="1.5" markerEnd="url(#arrow-escrow)" />

            <rect x="362" y="16" width="120" height="40" rx="8" fill="var(--status-funded-bg)" stroke="var(--status-funded-dot)" strokeWidth="1.25" />
            <text x="422" y="40" textAnchor="middle" fill="var(--status-funded-fg)" fontSize="13" fontWeight="600">Funded</text>

            <line x1="482" y1="36" x2="532" y2="36" stroke="var(--text-muted)" strokeWidth="1.5" markerEnd="url(#arrow-escrow)" />

            <rect x="538" y="16" width="130" height="40" rx="8" fill="var(--status-settled-bg)" stroke="var(--status-settled-dot)" strokeWidth="1.25" />
            <text x="603" y="40" textAnchor="middle" fill="var(--status-settled-fg)" fontSize="13" fontWeight="600">Completed</text>

            {/* Cancel branch */}
            <path d="M70 56 L70 110 L180 110" fill="none" stroke="var(--text-muted)" strokeWidth="1.25" strokeDasharray="4 3" markerEnd="url(#arrow-escrow)" />
            <path d="M246 56 L246 86" fill="none" stroke="var(--text-muted)" strokeWidth="1.25" strokeDasharray="4 3" markerEnd="url(#arrow-escrow)" />
            <rect x="186" y="92" width="120" height="36" rx="8" fill="var(--status-cancelled-bg)" stroke="var(--status-cancelled-dot)" strokeWidth="1.25" />
            <text x="246" y="114" textAnchor="middle" fill="var(--status-cancelled-fg)" fontSize="12" fontWeight="600">Cancelled</text>
            <text x="320" y="114" fill="var(--text-muted)" fontSize="11">Client can cancel only before funding</text>
          </svg>
        </div>
        <p className="text-xs sm:hidden" style={{ color: 'var(--text-muted)' }}>
          Swipe horizontally to view full diagram →
        </p>

        <h2 className="pt-2 text-xl font-medium" style={{ color: 'var(--text-primary)' }}>
          Milestone lifecycle (once Funded)
        </h2>
        <div
          className="overflow-x-auto rounded-xl border p-5"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-default)',
          }}
        >
          <svg
            viewBox="0 0 680 228"
            className="h-auto w-full min-w-[540px]"
            role="img"
            aria-label="Milestone lifecycle: Pending leads to Submitted, Expired Refunded on missed deadline, or Disputed; Submitted leads to Approved, Timed Out, or Disputed; Disputed leads to Resolved"
          >
            <defs>
              <marker id="arrow-ms" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                <path d="M0,0 L8,4 L0,8 Z" fill="var(--text-muted)" />
              </marker>
            </defs>
            <rect x="12" y="18" width="124" height="42" rx="8" fill="var(--status-created-bg)" stroke="var(--status-created-dot)" strokeWidth="1.25" />
            <text x="74" y="43" textAnchor="middle" fill="var(--status-created-fg)" fontSize="13" fontWeight="600">Pending</text>

            <line x1="136" y1="39" x2="210" y2="39" stroke="var(--text-muted)" strokeWidth="1.5" markerEnd="url(#arrow-ms)" />
            <text x="173" y="31" textAnchor="middle" fill="var(--text-muted)" fontSize="10">submit</text>

            <rect x="216" y="18" width="134" height="42" rx="8" fill="var(--status-submitted-bg)" stroke="var(--status-submitted-dot)" strokeWidth="1.25" />
            <text x="283" y="43" textAnchor="middle" fill="var(--status-submitted-fg)" fontSize="13" fontWeight="600">Submitted</text>

            <line x1="350" y1="39" x2="462" y2="39" stroke="var(--text-muted)" strokeWidth="1.5" markerEnd="url(#arrow-ms)" />
            <text x="406" y="31" textAnchor="middle" fill="var(--text-muted)" fontSize="10">approve / timeout</text>

            <rect x="468" y="18" width="194" height="42" rx="8" fill="var(--status-settled-bg)" stroke="var(--status-settled-dot)" strokeWidth="1.25" />
            <text x="565" y="43" textAnchor="middle" fill="var(--status-settled-fg)" fontSize="13" fontWeight="600">Approved / Timed Out</text>

            {/* Disputed row */}
            <path d="M104 60 L104 117 L210 117" fill="none" stroke="var(--text-muted)" strokeWidth="1.25" markerEnd="url(#arrow-ms)" />
            <path d="M283 60 L283 90" fill="none" stroke="var(--text-muted)" strokeWidth="1.25" markerEnd="url(#arrow-ms)" />
            <text x="157" y="109" textAnchor="middle" fill="var(--text-muted)" fontSize="10">dispute (provider)</text>
            <text x="292" y="80" fill="var(--text-muted)" fontSize="10">dispute (client)</text>

            <rect x="216" y="96" width="134" height="42" rx="8" fill="var(--status-disputed-bg)" stroke="var(--status-disputed-dot)" strokeWidth="1.25" />
            <text x="283" y="121" textAnchor="middle" fill="var(--status-disputed-fg)" fontSize="13" fontWeight="600">Disputed</text>

            <line x1="350" y1="117" x2="462" y2="117" stroke="var(--text-muted)" strokeWidth="1.5" markerEnd="url(#arrow-ms)" />
            <text x="406" y="109" textAnchor="middle" fill="var(--text-muted)" fontSize="10">resolve / stale</text>

            <rect x="468" y="96" width="194" height="42" rx="8" fill="var(--status-settled-bg)" stroke="var(--status-settled-dot)" strokeWidth="1.25" />
            <text x="565" y="121" textAnchor="middle" fill="var(--status-settled-fg)" fontSize="13" fontWeight="600">Resolved (zero-dust)</text>

            {/* Expired / Refunded branch from Pending */}
            <line x1="38" y1="60" x2="38" y2="166" stroke="var(--text-muted)" strokeWidth="1.25" markerEnd="url(#arrow-ms)" />
            <text x="46" y="150" fill="var(--text-muted)" fontSize="10">missed deadline</text>
            <rect x="12" y="172" width="164" height="42" rx="8" fill="var(--status-cancelled-bg)" stroke="var(--status-cancelled-dot)" strokeWidth="1.25" />
            <text x="94" y="197" textAnchor="middle" fill="var(--status-cancelled-fg)" fontSize="13" fontWeight="600">Expired / Refunded</text>
          </svg>
        </div>
        <p className="text-xs sm:hidden" style={{ color: 'var(--text-muted)' }}>
          Swipe horizontally to view full diagram →
        </p>
      </section>

      {/* FAQ */}
      <section className="mt-12">
        <h2 className="text-xl font-medium" style={{ color: 'var(--text-primary)' }}>
          Frequently asked questions
        </h2>

        <div className="mt-6 space-y-10">
          {FAQ_CATEGORIES.map((group) => (
            <div key={group.label}>
              <h3
                className="font-mono text-[11px] font-medium uppercase tracking-wider"
                style={{ color: 'var(--text-muted)' }}
              >
                {group.label}
              </h3>
              <div
                className="mt-3 divide-y border-y"
                style={{ borderColor: 'var(--border-default)' }}
              >
                {group.items.map((item) => (
                  <details key={item.q} className="group py-4">
                    <summary
                      className="flex cursor-pointer list-none items-center justify-between gap-4 text-sm font-medium sm:text-base"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      <span>{item.q}</span>
                      <span
                        className="shrink-0 font-mono text-base transition-transform group-open:rotate-45"
                        style={{ color: 'var(--text-muted)' }}
                        aria-hidden="true"
                      >
                        +
                      </span>
                    </summary>
                    <p
                      className="mt-2.5 max-w-[68ch] text-sm leading-relaxed"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {item.a}
                    </p>
                  </details>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Safety & Contract Reference */}
      <section
        className="mt-12 rounded-xl border p-6"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-default)',
        }}
      >
        <h2 className="text-base font-medium" style={{ color: 'var(--text-primary)' }}>
          Important safety notes
        </h2>
        <ul className="mt-3 space-y-2 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          <li>
            This deployment runs on <strong>Base Sepolia testnet</strong> (chain ID <span className="font-mono">84532</span>). Do not send mainnet assets.
          </li>
          <li>
            Timeout protections handle unresponsive parties (silence-only liveness). Always pick an arbiter both client and provider genuinely trust.
          </li>
          <li>
            Verified contract:{' '}
            <a
              href={explorerAddressUrl(VAULT_CONFIG.contractAddress)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-mono text-xs underline"
              style={{ color: 'var(--accent)' }}
            >
              {VAULT_CONFIG.contractAddress}
              <ExternalLink className="h-3 w-3" strokeWidth={1.5} />
            </a>
          </li>
        </ul>

        <div className="mt-5 flex flex-wrap gap-3">
          <Link
            to="/dashboard"
            className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-sm font-medium"
          >
            Browse live escrows
            <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
          </Link>
          <Link
            to="/create"
            className="btn-primary rounded-lg px-4 py-2 text-sm font-medium"
          >
            Create an escrow
          </Link>
        </div>
      </section>
    </div>
  );
}
