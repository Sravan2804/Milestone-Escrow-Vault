// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";
import {MilestoneEscrowVault} from "../../src/MilestoneEscrowVault.sol";
import {IMilestoneEscrowVault} from "../../src/interfaces/IMilestoneEscrowVault.sol";
import {MockERC20} from "../mocks/MockERC20.sol";

/// @notice Bounded stateful fuzzing handler for MilestoneEscrowVault with fail_on_revert = true.
contract Handler is Test {
    MilestoneEscrowVault public immutable VAULT;
    MockERC20 public immutable USDC;
    MockERC20 public immutable WETH;

    address[] public actors;
    address[] public tokens;

    uint256[] internal _createdIds;
    uint256[] internal _acceptedIds;
    uint256[] internal _fundedIds;

    struct CallCounts {
        uint256 create;
        uint256 accept;
        uint256 cancel;
        uint256 fund;
        uint256 submit;
        uint256 approve;
        uint256 timeout;
        uint256 refundExpired;
        uint256 dispute;
        uint256 resolve;
        uint256 staleDispute;
        uint256 withdraw;
        uint256 warp;
        uint256 donate;
    }

    CallCounts public counts;

    constructor(MilestoneEscrowVault vault_, MockERC20 usdc_, MockERC20 weth_) {
        VAULT = vault_;
        USDC = usdc_;
        WETH = weth_;

        actors.push(makeAddr("actor0"));
        actors.push(makeAddr("actor1"));
        actors.push(makeAddr("actor2"));
        actors.push(makeAddr("actor3"));

        tokens.push(address(0));
        tokens.push(address(usdc_));
        tokens.push(address(weth_));
    }

    /*//////////////////////////////////////////////////////////////
                             VIEW HELPERS
    //////////////////////////////////////////////////////////////*/

    function getActors() external view returns (address[] memory) {
        return actors;
    }

    function getTokens() external view returns (address[] memory) {
        return tokens;
    }

    function getCounts() external view returns (CallCounts memory) {
        return counts;
    }

    /*//////////////////////////////////////////////////////////////
                           HANDLER ACTIONS
    //////////////////////////////////////////////////////////////*/

    function create(
        uint256 actorSeed,
        uint256 tokenSeed,
        uint8 milestoneCountSeed,
        uint64 reviewWindowSeed,
        uint64 arbWindowSeed,
        uint64 deliverySeed,
        uint128 amountSeed
    ) external {
        if (VAULT.nextEscrowId() >= 25) return;

        (address client, address provider, address arbiter) = _pickRoles(actorSeed);
        address token = tokens[tokenSeed % tokens.length];
        uint64 reviewWin = uint64(bound(reviewWindowSeed, VAULT.MIN_REVIEW_WINDOW(), VAULT.MAX_REVIEW_WINDOW()));
        uint64 arbWin = uint64(bound(arbWindowSeed, VAULT.MIN_ARBITRATION_WINDOW(), VAULT.MAX_ARBITRATION_WINDOW()));

        IMilestoneEscrowVault.MilestoneInput[] memory inputs =
            _buildMilestones(milestoneCountSeed, deliverySeed, amountSeed);

        vm.prank(client);
        uint256 escrowId = VAULT.createEscrow(provider, arbiter, token, reviewWin, arbWin, inputs);
        _createdIds.push(escrowId);
        counts.create++;
    }

    function _pickRoles(uint256 seed) private view returns (address client, address provider, address arbiter) {
        uint256 n = actors.length;
        uint256 cIdx = seed % n;
        uint256 pIdx = (cIdx + 1 + ((seed >> 4) % (n - 1))) % n;
        uint256 aIdx = (cIdx + 1 + ((seed >> 8) % (n - 1))) % n;
        if (aIdx == pIdx) {
            aIdx = (aIdx + 1) % n;
            if (aIdx == cIdx) aIdx = (aIdx + 1) % n;
        }
        return (actors[cIdx], actors[pIdx], actors[aIdx]);
    }

    function _buildMilestones(uint8 countSeed, uint64 deliverySeed, uint128 amountSeed)
        private
        view
        returns (IMilestoneEscrowVault.MilestoneInput[] memory inputs)
    {
        uint256 mCount = bound(countSeed, 1, 5);
        inputs = new IMilestoneEscrowVault.MilestoneInput[](mCount);
        for (uint256 i = 0; i < mCount; ++i) {
            uint128 amt = uint128(bound(uint256(amountSeed) + i * 17, 1, 10 ether));
            uint64 dWin = uint64(
                bound(uint256(deliverySeed) + i * 1 days, VAULT.MIN_DELIVERY_WINDOW(), VAULT.MAX_DELIVERY_WINDOW())
            );
            inputs[i] = IMilestoneEscrowVault.MilestoneInput({amount: amt, deliveryWindow: dWin});
        }
    }

    function accept(uint256 seed) external {
        if (_createdIds.length == 0) return;
        uint256 idx = seed % _createdIds.length;
        uint256 escrowId = _createdIds[idx];
        IMilestoneEscrowVault.Escrow memory e = VAULT.getEscrow(escrowId);
        if (e.status != IMilestoneEscrowVault.EscrowStatus.Created) return;

        vm.prank(e.provider);
        VAULT.acceptEscrow(escrowId);

        _removeAt(_createdIds, idx);
        _acceptedIds.push(escrowId);
        counts.accept++;
    }

    function cancel(uint256 seed) external {
        bool pickAccepted = (seed & 1) == 1 && _acceptedIds.length > 0;
        if (pickAccepted) {
            uint256 idx = seed % _acceptedIds.length;
            uint256 escrowId = _acceptedIds[idx];
            IMilestoneEscrowVault.Escrow memory e = VAULT.getEscrow(escrowId);
            if (e.status != IMilestoneEscrowVault.EscrowStatus.Accepted) return;

            vm.prank(e.client);
            VAULT.cancelEscrow(escrowId);
            _removeAt(_acceptedIds, idx);
            counts.cancel++;
        } else if (_createdIds.length > 0) {
            uint256 idx = seed % _createdIds.length;
            uint256 escrowId = _createdIds[idx];
            IMilestoneEscrowVault.Escrow memory e = VAULT.getEscrow(escrowId);
            if (e.status != IMilestoneEscrowVault.EscrowStatus.Created) return;

            vm.prank(e.client);
            VAULT.cancelEscrow(escrowId);
            _removeAt(_createdIds, idx);
            counts.cancel++;
        }
    }

    function fund(uint256 seed) external {
        if (_acceptedIds.length == 0) return;
        uint256 idx = seed % _acceptedIds.length;
        uint256 escrowId = _acceptedIds[idx];
        IMilestoneEscrowVault.Escrow memory e = VAULT.getEscrow(escrowId);
        if (e.status != IMilestoneEscrowVault.EscrowStatus.Accepted) return;

        if (e.token == address(0)) {
            vm.deal(e.client, e.client.balance + e.totalAmount);
            vm.prank(e.client);
            VAULT.fundEscrow{value: e.totalAmount}(escrowId);
        } else {
            MockERC20(e.token).mint(e.client, e.totalAmount);
            vm.startPrank(e.client);
            MockERC20(e.token).approve(address(VAULT), e.totalAmount);
            VAULT.fundEscrow(escrowId);
            vm.stopPrank();
        }

        _removeAt(_acceptedIds, idx);
        _fundedIds.push(escrowId);
        counts.fund++;
    }

    function submit(uint256 escrowSeed, uint256 milestoneSeed, bytes32 deliverableHash) external {
        (bool ok,, uint256 escrowId, uint256 mId) =
            _pickMilestone(escrowSeed, milestoneSeed, IMilestoneEscrowVault.MilestoneStatus.Pending);
        if (!ok) return;

        IMilestoneEscrowVault.Escrow memory e = VAULT.getEscrow(escrowId);
        IMilestoneEscrowVault.Milestone memory m = VAULT.getMilestone(escrowId, mId);
        if (block.timestamp >= uint256(e.fundedAt) + m.deliveryWindow) return;
        if (deliverableHash == bytes32(0)) {
            deliverableHash = keccak256(abi.encodePacked(escrowId, mId, block.timestamp));
        }

        vm.prank(e.provider);
        VAULT.submitMilestone(escrowId, mId, deliverableHash);
        counts.submit++;
    }

    function approve(uint256 escrowSeed, uint256 milestoneSeed) external {
        (bool ok, uint256 fIdx, uint256 escrowId, uint256 mId) =
            _pickMilestone(escrowSeed, milestoneSeed, IMilestoneEscrowVault.MilestoneStatus.Submitted);
        if (!ok) return;

        vm.prank(VAULT.getEscrow(escrowId).client);
        VAULT.approveMilestone(escrowId, mId);
        _syncCompletion(fIdx, escrowId);
        counts.approve++;
    }

    function timeout(uint256 escrowSeed, uint256 milestoneSeed) external {
        (bool ok, uint256 fIdx, uint256 escrowId, uint256 mId) =
            _pickMilestone(escrowSeed, milestoneSeed, IMilestoneEscrowVault.MilestoneStatus.Submitted);
        if (!ok) return;

        IMilestoneEscrowVault.Escrow memory e = VAULT.getEscrow(escrowId);
        IMilestoneEscrowVault.Milestone memory m = VAULT.getMilestone(escrowId, mId);
        if (block.timestamp < uint256(m.statusChangedAt) + e.reviewWindow) return;

        vm.prank(e.provider);
        VAULT.claimTimedOutMilestone(escrowId, mId);
        _syncCompletion(fIdx, escrowId);
        counts.timeout++;
    }

    function refundExpired(uint256 escrowSeed, uint256 milestoneSeed) external {
        (bool ok, uint256 fIdx, uint256 escrowId, uint256 mId) =
            _pickMilestone(escrowSeed, milestoneSeed, IMilestoneEscrowVault.MilestoneStatus.Pending);
        if (!ok) return;

        IMilestoneEscrowVault.Escrow memory e = VAULT.getEscrow(escrowId);
        IMilestoneEscrowVault.Milestone memory m = VAULT.getMilestone(escrowId, mId);
        if (block.timestamp < uint256(e.fundedAt) + m.deliveryWindow) return;

        vm.prank(e.client);
        VAULT.refundExpiredMilestone(escrowId, mId);
        _syncCompletion(fIdx, escrowId);
        counts.refundExpired++;
    }

    function dispute(uint256 escrowSeed, uint256 milestoneSeed, bool preferSubmitted) external {
        IMilestoneEscrowVault.MilestoneStatus targetStatus = preferSubmitted
            ? IMilestoneEscrowVault.MilestoneStatus.Submitted
            : IMilestoneEscrowVault.MilestoneStatus.Pending;

        (bool ok,, uint256 escrowId, uint256 mId) = _pickMilestone(escrowSeed, milestoneSeed, targetStatus);
        if (!ok) {
            targetStatus = preferSubmitted
                ? IMilestoneEscrowVault.MilestoneStatus.Pending
                : IMilestoneEscrowVault.MilestoneStatus.Submitted;
            (ok,, escrowId, mId) = _pickMilestone(escrowSeed, milestoneSeed, targetStatus);
            if (!ok) return;
        }

        IMilestoneEscrowVault.Escrow memory e = VAULT.getEscrow(escrowId);
        IMilestoneEscrowVault.Milestone memory m = VAULT.getMilestone(escrowId, mId);
        if (m.status == IMilestoneEscrowVault.MilestoneStatus.Pending) {
            if (block.timestamp >= uint256(e.fundedAt) + m.deliveryWindow) return;
            vm.prank(e.provider);
            VAULT.raiseDispute(escrowId, mId);
        } else {
            if (block.timestamp >= uint256(m.statusChangedAt) + e.reviewWindow) return;
            vm.prank(e.client);
            VAULT.raiseDispute(escrowId, mId);
        }
        counts.dispute++;
    }

    function resolve(uint256 escrowSeed, uint256 milestoneSeed, uint128 shareSeed) external {
        (bool ok, uint256 fIdx, uint256 escrowId, uint256 mId) =
            _pickMilestone(escrowSeed, milestoneSeed, IMilestoneEscrowVault.MilestoneStatus.Disputed);
        if (!ok) return;

        IMilestoneEscrowVault.Escrow memory e = VAULT.getEscrow(escrowId);
        IMilestoneEscrowVault.Milestone memory m = VAULT.getMilestone(escrowId, mId);
        if (block.timestamp >= uint256(m.statusChangedAt) + e.arbitrationWindow) return;

        uint128 providerAmount = uint128(bound(shareSeed, 0, m.amount));
        vm.prank(e.arbiter);
        VAULT.resolveDispute(escrowId, mId, providerAmount);
        _syncCompletion(fIdx, escrowId);
        counts.resolve++;
    }

    function staleDispute(uint256 escrowSeed, uint256 milestoneSeed, bool asClient) external {
        (bool ok, uint256 fIdx, uint256 escrowId, uint256 mId) =
            _pickMilestone(escrowSeed, milestoneSeed, IMilestoneEscrowVault.MilestoneStatus.Disputed);
        if (!ok) return;

        IMilestoneEscrowVault.Escrow memory e = VAULT.getEscrow(escrowId);
        IMilestoneEscrowVault.Milestone memory m = VAULT.getMilestone(escrowId, mId);
        if (block.timestamp < uint256(m.statusChangedAt) + e.arbitrationWindow) return;

        vm.prank(asClient ? e.client : e.provider);
        VAULT.claimStaleDispute(escrowId, mId);
        _syncCompletion(fIdx, escrowId);
        counts.staleDispute++;
    }

    function withdraw(uint256 actorSeed, uint256 tokenSeed) external {
        address actor = actors[actorSeed % actors.length];
        address token = tokens[tokenSeed % tokens.length];
        if (VAULT.claimableBalances(actor, token) == 0) return;

        vm.prank(actor);
        VAULT.withdraw(token);
        counts.withdraw++;
    }

    function warp(uint32 deltaSeed) external {
        uint256 delta = bound(deltaSeed, 1 hours, 15 days);
        vm.warp(block.timestamp + delta);
        counts.warp++;
    }

    function donate(uint256 tokenSeed, uint96 amountSeed) external {
        address token = tokens[tokenSeed % tokens.length];
        uint256 amt = bound(amountSeed, 1, 1 ether);
        if (token == address(0)) {
            vm.deal(address(VAULT), address(VAULT).balance + amt);
        } else {
            MockERC20(token).mint(address(VAULT), amt);
        }
        counts.donate++;
    }

    /*//////////////////////////////////////////////////////////////
                           INTERNAL HELPERS
    //////////////////////////////////////////////////////////////*/

    function _pickMilestone(uint256 escrowSeed, uint256 milestoneSeed, IMilestoneEscrowVault.MilestoneStatus desired)
        private
        view
        returns (bool found, uint256 fundedIdx, uint256 escrowId, uint256 milestoneId)
    {
        uint256 len = _fundedIds.length;
        if (len == 0) return (false, 0, 0, 0);

        uint256 start = escrowSeed % len;
        for (uint256 offset = 0; offset < len; ++offset) {
            uint256 fIdx = (start + offset) % len;
            uint256 eId = _fundedIds[fIdx];
            IMilestoneEscrowVault.Escrow memory e = VAULT.getEscrow(eId);
            if (e.status != IMilestoneEscrowVault.EscrowStatus.Funded) continue;

            uint256 mLen = e.milestoneCount;
            uint256 mStart = milestoneSeed % mLen;
            for (uint256 mOff = 0; mOff < mLen; ++mOff) {
                uint256 mId = (mStart + mOff) % mLen;
                if (VAULT.getMilestone(eId, mId).status == desired) {
                    return (true, fIdx, eId, mId);
                }
            }
        }
        return (false, 0, 0, 0);
    }

    function _syncCompletion(uint256 fundedIdx, uint256 escrowId) private {
        if (VAULT.getEscrow(escrowId).status == IMilestoneEscrowVault.EscrowStatus.Completed) {
            _removeAt(_fundedIds, fundedIdx);
        }
    }

    function _removeAt(uint256[] storage arr, uint256 index) private {
        uint256 last = arr.length - 1;
        if (index != last) {
            arr[index] = arr[last];
        }
        arr.pop();
    }
}
