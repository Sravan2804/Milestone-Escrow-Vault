import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { keccak256, toBytes } from 'viem';
import { describe, expect, it, vi } from 'vitest';
import { ResolveDisputeModal } from '../components/escrow/ResolveDisputeModal';
import { SubmitDeliverableModal } from '../components/escrow/SubmitDeliverableModal';
import { NATIVE_ETH_ADDRESS, ZERO_BYTES32 } from '../contracts/config';

describe('escrow action modals', () => {
  it('SubmitDeliverableModal live-hashes text and validates raw bytes32 mode', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();

    render(
      <SubmitDeliverableModal
        open
        milestoneNumber={1}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    const submitBtn = screen.getByRole('button', { name: 'Submit Deliverable' });
    expect(submitBtn).toBeDisabled();

    const url = 'https://github.com/acme/repo/pull/1';
    await user.type(screen.getByLabelText(/IPFS CID/i), url);

    const expectedHash = keccak256(toBytes(url));
    expect(screen.getByText(expectedHash)).toBeInTheDocument();
    expect(submitBtn).toBeEnabled();

    // Switch to raw mode and verify zero hash is rejected
    await user.click(screen.getByRole('button', { name: 'Raw bytes32 Hash' }));
    await user.type(screen.getByLabelText(/32-byte keccak256/i), ZERO_BYTES32);
    expect(screen.getByText(/cannot be all zeros/i)).toBeInTheDocument();
    expect(submitBtn).toBeDisabled();
  });

  it('ResolveDisputeModal enforces zero-dust split on odd wei amount', async () => {
    const user = userEvent.setup();
    const onResolve = vi.fn();
    const oddWeiAmount = 1000000000000000001n;

    render(
      <ResolveDisputeModal
        open
        milestoneNumber={2}
        amount={oddWeiAmount}
        tokenMeta={{
          address: NATIVE_ETH_ADDRESS,
          symbol: 'ETH',
          name: 'Ether',
          decimals: 18,
          isNative: true,
        }}
        onClose={vi.fn()}
        onResolve={onResolve}
      />,
    );

    expect(
      screen.getByText(/1000000000000000001 \/ 1000000000000000001 wei \(0 dust\)/i),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: '100% (Full Provider)' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Resolution' }));
    expect(onResolve).toHaveBeenCalledWith(oddWeiAmount);

    await user.click(screen.getByRole('button', { name: '0% (Full Client)' }));
    await user.click(screen.getByRole('button', { name: 'Confirm Resolution' }));
    expect(onResolve).toHaveBeenCalledWith(0n);

    // Exact '0.00' should be accepted as zero provider share
    const input = screen.getByLabelText(/Exact provider amount/i);
    await user.clear(input);
    await user.type(input, '0.00');
    await user.click(screen.getByRole('button', { name: 'Confirm Resolution' }));
    expect(onResolve).toHaveBeenLastCalledWith(0n);
  });

  it('SubmitDeliverableModal resets state when reopened for a different milestone', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <SubmitDeliverableModal
        open
        milestoneNumber={1}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    await user.type(screen.getByLabelText(/IPFS CID/i), 'https://example.com/v1');
    expect(screen.getByLabelText(/IPFS CID/i)).toHaveValue('https://example.com/v1');

    rerender(
      <SubmitDeliverableModal
        open
        milestoneNumber={2}
        onClose={vi.fn()}
        onSubmit={vi.fn()}
      />,
    );
    expect(screen.getByLabelText(/IPFS CID/i)).toHaveValue('');
  });

  it('SubmitDeliverableModal preserves typed deliverable URL across parent re-renders with new onClose references', async () => {
    const user = userEvent.setup();
    const { rerender } = render(
      <SubmitDeliverableModal
        open
        milestoneNumber={1}
        busy={false}
        onClose={() => undefined}
        onSubmit={() => undefined}
      />,
    );

    const input = screen.getByLabelText(/IPFS CID/i);
    await user.type(input, 'https://github.com/org/repo/pull/42');
    expect(input).toHaveValue('https://github.com/org/repo/pull/42');

    // Simulate parent EscrowDetailPage 1s useChainClock re-render passing fresh inline callbacks
    rerender(
      <SubmitDeliverableModal
        open
        milestoneNumber={1}
        busy={false}
        onClose={() => undefined}
        onSubmit={() => undefined}
      />,
    );

    expect(screen.getByLabelText(/IPFS CID/i)).toHaveValue(
      'https://github.com/org/repo/pull/42',
    );
  });
});
