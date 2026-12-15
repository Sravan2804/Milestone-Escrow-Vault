// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {IMilestoneEscrowVault} from "./interfaces/IMilestoneEscrowVault.sol";

/// @title MilestoneEscrowVault
/// @notice Multi-asset milestone escrow vault with explicit provider consent, bounded liveness clocks,
///         neutral arbitration, work-aware stale-dispute fallbacks, and pull-over-push withdrawals.
contract MilestoneEscrowVault is IMilestoneEscrowVault, ReentrancyGuardTransient {
    using SafeERC20 for IERC20;

    /*//////////////////////////////////////////////////////////////
                               CONSTANTS
    //////////////////////////////////////////////////////////////*/

    uint256 public constant MAX_MILESTONES = 20;
    uint64 public constant MIN_DELIVERY_WINDOW = 1 days;
    uint64 public constant MAX_DELIVERY_WINDOW = 180 days;
    uint64 public constant MIN_REVIEW_WINDOW = 1 days;
    uint64 public constant MAX_REVIEW_WINDOW = 30 days;
    uint64 public constant MIN_ARBITRATION_WINDOW = 3 days;
    uint64 public constant MAX_ARBITRATION_WINDOW = 30 days;

    /*//////////////////////////////////////////////////////////////
                                STORAGE
    //////////////////////////////////////////////////////////////*/

    uint256 public nextEscrowId;

    mapping(uint256 escrowId => Escrow) private _escrows;
    mapping(uint256 escrowId => mapping(uint256 milestoneId => Milestone)) private _milestones;
    mapping(address account => mapping(address token => uint256)) public claimableBalances;
    mapping(address token => uint256) public totalLocked;
    mapping(address token => uint256) public totalClaimable;

    /*//////////////////////////////////////////////////////////////
                           ESCROW LIFECYCLE
    //////////////////////////////////////////////////////////////*/

    /// @notice Proposes a new milestone escrow with msg.sender as client.
    function createEscrow(
        address provider,
        address arbiter,
        address token,
        uint64 reviewWindow,
        uint64 arbitrationWindow,
        MilestoneInput[] calldata milestones
    ) external returns (uint256 escrowId) {
        if (provider == address(0) || arbiter == address(0)) revert ZeroAddress();
        if (msg.sender == provider || msg.sender == arbiter || provider == arbiter) revert DuplicateRole();
        if (token != address(0) && token.code.length == 0) revert InvalidTokenContract(token);
        if (reviewWindow < MIN_REVIEW_WINDOW || reviewWindow > MAX_REVIEW_WINDOW) {
            revert InvalidReviewWindow(reviewWindow);
        }
        if (arbitrationWindow < MIN_ARBITRATION_WINDOW || arbitrationWindow > MAX_ARBITRATION_WINDOW) {
            revert InvalidArbitrationWindow(arbitrationWindow);
        }

        uint256 count = milestones.length;
        if (count == 0 || count > MAX_MILESTONES) revert InvalidMilestoneCount(count);

        escrowId = nextEscrowId;
        unchecked {
            nextEscrowId = escrowId + 1;
        }

        uint256 total = 0;
        for (uint256 i = 0; i < count; ++i) {
            uint128 mAmount = milestones[i].amount;
            uint64 dWindow = milestones[i].deliveryWindow;
            if (mAmount == 0) revert ZeroMilestoneAmount(i);
            if (dWindow < MIN_DELIVERY_WINDOW || dWindow > MAX_DELIVERY_WINDOW) {
                revert InvalidDeliveryWindow(dWindow);
            }
            total += mAmount;
            _milestones[escrowId][i] = Milestone({
                amount: mAmount,
                status: MilestoneStatus.Pending,
                statusChangedAt: 0,
                deliveryWindow: dWindow,
                deliverableHash: bytes32(0)
            });
        }

        uint128 total128 = SafeCast.toUint128(total);
        uint8 count8 = SafeCast.toUint8(count);

        _escrows[escrowId] = Escrow({
            client: msg.sender,
            reviewWindow: reviewWindow,
            status: EscrowStatus.Created,
            milestoneCount: count8,
            settledCount: 0,
            provider: provider,
            arbitrationWindow: arbitrationWindow,
            arbiter: arbiter,
            token: token,
            fundedAt: 0,
            totalAmount: total128,
            remainingBalance: 0
        });

        emit EscrowCreated(
            escrowId, msg.sender, provider, arbiter, token, total128, reviewWindow, arbitrationWindow, count8
        );
    }

    /// @notice Records explicit provider consent to milestone amounts, arbiter, and deadlines.
    function acceptEscrow(uint256 escrowId) external {
        Escrow storage escrow = _getEscrow(escrowId);
        _requireCaller(escrow.provider);
        _requireEscrowStatus(escrow.status, EscrowStatus.Created);

        escrow.status = EscrowStatus.Accepted;
        emit EscrowAccepted(escrowId, msg.sender);
    }

    /// @notice Cancels an unfunded escrow while in Created or Accepted state.
    function cancelEscrow(uint256 escrowId) external {
        Escrow storage escrow = _getEscrow(escrowId);
        _requireCaller(escrow.client);

        EscrowStatus current = escrow.status;
        if (current != EscrowStatus.Created && current != EscrowStatus.Accepted) {
            revert InvalidEscrowStatusForCancel(current);
        }

        escrow.status = EscrowStatus.Cancelled;
        emit EscrowCancelled(escrowId, msg.sender);
    }

    /// @notice Locks exact ETH or ERC-20 funds for an accepted escrow and starts delivery clocks.
    function fundEscrow(uint256 escrowId) external payable nonReentrant {
        Escrow storage escrow = _getEscrow(escrowId);
        _requireCaller(escrow.client);
        _requireEscrowStatus(escrow.status, EscrowStatus.Accepted);

        uint128 amount = escrow.totalAmount;
        address token = escrow.token;
        uint64 fundedAt = SafeCast.toUint64(block.timestamp);

        escrow.status = EscrowStatus.Funded;
        escrow.fundedAt = fundedAt;
        escrow.remainingBalance = amount;
        totalLocked[token] += amount;

        if (token == address(0)) {
            if (msg.value != amount) revert InvalidMsgValue(msg.value, amount);
        } else {
            if (msg.value != 0) revert UnexpectedEthValue(msg.value);
            uint256 balanceBefore = IERC20(token).balanceOf(address(this));
            IERC20(token).safeTransferFrom(msg.sender, address(this), amount);
            uint256 balanceAfter = IERC20(token).balanceOf(address(this));
            uint256 received = balanceAfter - balanceBefore;
            if (received != amount) revert FeeOnTransferNotSupported(received, amount);
        }

        emit EscrowFunded(escrowId, msg.sender, token, amount, fundedAt);
    }

    /*//////////////////////////////////////////////////////////////
                          MILESTONE EXECUTION
    //////////////////////////////////////////////////////////////*/

    /// @notice Submits a non-zero deliverable hash for a pending milestone before deliveryWindow expires.
    function submitMilestone(uint256 escrowId, uint256 milestoneId, bytes32 deliverableHash) external {
        (Escrow storage escrow, Milestone storage milestone) = _getFundedEscrowAndMilestone(escrowId, milestoneId);
        _requireCaller(escrow.provider);
        _requireMilestoneStatus(milestone.status, MilestoneStatus.Pending);

        if (deliverableHash == bytes32(0)) revert EmptyDeliverableHash();

        uint256 deadline = uint256(escrow.fundedAt) + milestone.deliveryWindow;
        if (block.timestamp >= deadline) revert DeadlinePassed(block.timestamp, deadline);

        milestone.status = MilestoneStatus.Submitted;
        milestone.deliverableHash = deliverableHash;
        milestone.statusChangedAt = SafeCast.toUint64(block.timestamp);

        emit MilestoneSubmitted(escrowId, milestoneId, deliverableHash);
    }

    /// @notice Approves a submitted milestone at any time and credits provider claimable balance.
    function approveMilestone(uint256 escrowId, uint256 milestoneId) external {
        (Escrow storage escrow, Milestone storage milestone) = _getFundedEscrowAndMilestone(escrowId, milestoneId);
        _requireCaller(escrow.client);
        _requireMilestoneStatus(milestone.status, MilestoneStatus.Submitted);

        uint128 amount = milestone.amount;
        bool completed = _settleMilestone(escrow, milestone, MilestoneStatus.Approved, amount, 0);

        emit MilestoneApproved(escrowId, milestoneId, amount);
        if (completed) emit EscrowCompleted(escrowId);
    }

    /// @notice Allows provider to claim a submitted milestone once reviewWindow has elapsed.
    function claimTimedOutMilestone(uint256 escrowId, uint256 milestoneId) external {
        (Escrow storage escrow, Milestone storage milestone) = _getFundedEscrowAndMilestone(escrowId, milestoneId);
        _requireCaller(escrow.provider);
        _requireMilestoneStatus(milestone.status, MilestoneStatus.Submitted);

        uint256 deadline = uint256(milestone.statusChangedAt) + escrow.reviewWindow;
        if (block.timestamp < deadline) revert DeadlineNotReached(block.timestamp, deadline);

        uint128 amount = milestone.amount;
        bool completed = _settleMilestone(escrow, milestone, MilestoneStatus.TimedOut, amount, 0);

        emit MilestoneTimedOut(escrowId, milestoneId, amount);
        if (completed) emit EscrowCompleted(escrowId);
    }

    /// @notice Refunds an undelivered pending milestone to client once deliveryWindow has elapsed.
    function refundExpiredMilestone(uint256 escrowId, uint256 milestoneId) external {
        (Escrow storage escrow, Milestone storage milestone) = _getFundedEscrowAndMilestone(escrowId, milestoneId);
        _requireCaller(escrow.client);
        _requireMilestoneStatus(milestone.status, MilestoneStatus.Pending);

        uint256 deadline = uint256(escrow.fundedAt) + milestone.deliveryWindow;
        if (block.timestamp < deadline) revert DeadlineNotReached(block.timestamp, deadline);

        uint128 amount = milestone.amount;
        bool completed = _settleMilestone(escrow, milestone, MilestoneStatus.Resolved, 0, amount);

        emit MilestoneExpiredRefunded(escrowId, milestoneId, amount);
        if (completed) emit EscrowCompleted(escrowId);
    }

    /*//////////////////////////////////////////////////////////////
                           DISPUTE RESOLUTION
    //////////////////////////////////////////////////////////////*/

    /// @notice Freezes a pending (provider) or submitted (client) milestone into Disputed before its deadline.
    function raiseDispute(uint256 escrowId, uint256 milestoneId) external {
        (Escrow storage escrow, Milestone storage milestone) = _getFundedEscrowAndMilestone(escrowId, milestoneId);
        MilestoneStatus mStatus = milestone.status;

        if (mStatus == MilestoneStatus.Pending) {
            if (msg.sender != escrow.provider) revert UnauthorizedDisputeCaller(msg.sender);
            uint256 deadline = uint256(escrow.fundedAt) + milestone.deliveryWindow;
            if (block.timestamp >= deadline) revert DeadlinePassed(block.timestamp, deadline);
        } else if (mStatus == MilestoneStatus.Submitted) {
            if (msg.sender != escrow.client) revert UnauthorizedDisputeCaller(msg.sender);
            uint256 deadline = uint256(milestone.statusChangedAt) + escrow.reviewWindow;
            if (block.timestamp >= deadline) revert DeadlinePassed(block.timestamp, deadline);
        } else {
            revert InvalidMilestoneStatus(mStatus);
        }

        milestone.status = MilestoneStatus.Disputed;
        milestone.statusChangedAt = SafeCast.toUint64(block.timestamp);

        emit DisputeRaised(escrowId, milestoneId, msg.sender);
    }

    /// @notice Resolves a disputed milestone within arbitrationWindow with zero-dust split.
    function resolveDispute(uint256 escrowId, uint256 milestoneId, uint128 providerAmount) external {
        (Escrow storage escrow, Milestone storage milestone) = _getFundedEscrowAndMilestone(escrowId, milestoneId);
        _requireCaller(escrow.arbiter);
        _requireMilestoneStatus(milestone.status, MilestoneStatus.Disputed);

        uint256 deadline = uint256(milestone.statusChangedAt) + escrow.arbitrationWindow;
        if (block.timestamp >= deadline) revert DeadlinePassed(block.timestamp, deadline);

        uint128 amount = milestone.amount;
        if (providerAmount > amount) revert InvalidResolutionAmount(providerAmount, amount);
        uint128 clientAmount = amount - providerAmount;

        bool completed = _settleMilestone(escrow, milestone, MilestoneStatus.Resolved, providerAmount, clientAmount);

        emit DisputeResolved(escrowId, milestoneId, providerAmount, clientAmount);
        if (completed) emit EscrowCompleted(escrowId);
    }

    /// @notice Executes work-aware fallback once arbitrationWindow has elapsed without arbiter action.
    function claimStaleDispute(uint256 escrowId, uint256 milestoneId) external {
        (Escrow storage escrow, Milestone storage milestone) = _getFundedEscrowAndMilestone(escrowId, milestoneId);
        if (msg.sender != escrow.client && msg.sender != escrow.provider) {
            revert UnauthorizedDisputeCaller(msg.sender);
        }
        _requireMilestoneStatus(milestone.status, MilestoneStatus.Disputed);

        uint256 deadline = uint256(milestone.statusChangedAt) + escrow.arbitrationWindow;
        if (block.timestamp < deadline) revert DeadlineNotReached(block.timestamp, deadline);

        uint128 amount = milestone.amount;
        uint128 providerAmount = milestone.deliverableHash == bytes32(0) ? 0 : amount / 2;
        uint128 clientAmount = amount - providerAmount;

        bool completed = _settleMilestone(escrow, milestone, MilestoneStatus.Resolved, providerAmount, clientAmount);

        emit StaleDisputeClaimed(escrowId, milestoneId, providerAmount, clientAmount);
        if (completed) emit EscrowCompleted(escrowId);
    }

    /*//////////////////////////////////////////////////////////////
                             PULL PAYMENTS
    //////////////////////////////////////////////////////////////*/

    /// @notice Withdraws all claimable balance of `token` for msg.sender using CEI and transient guard.
    function withdraw(address token) external nonReentrant {
        uint256 amount = claimableBalances[msg.sender][token];
        if (amount == 0) revert NothingToWithdraw();

        claimableBalances[msg.sender][token] = 0;
        totalClaimable[token] -= amount;

        emit Withdrawn(msg.sender, token, amount);

        if (token == address(0)) {
            (bool ok,) = payable(msg.sender).call{value: amount}("");
            if (!ok) revert EthTransferFailed();
        } else {
            IERC20(token).safeTransfer(msg.sender, amount);
        }
    }

    /*//////////////////////////////////////////////////////////////
                             VIEW FUNCTIONS
    //////////////////////////////////////////////////////////////*/

    function getEscrow(uint256 escrowId) external view returns (Escrow memory) {
        return _getEscrow(escrowId);
    }

    function getMilestone(uint256 escrowId, uint256 milestoneId) external view returns (Milestone memory) {
        Escrow storage escrow = _getEscrow(escrowId);
        if (milestoneId >= escrow.milestoneCount) revert MilestoneNotFound(escrowId, milestoneId);
        return _milestones[escrowId][milestoneId];
    }

    function getMilestones(uint256 escrowId) external view returns (Milestone[] memory list) {
        Escrow storage escrow = _getEscrow(escrowId);
        uint256 count = escrow.milestoneCount;
        list = new Milestone[](count);
        for (uint256 i = 0; i < count; ++i) {
            list[i] = _milestones[escrowId][i];
        }
    }

    /*//////////////////////////////////////////////////////////////
                            INTERNAL HELPERS
    //////////////////////////////////////////////////////////////*/

    function _getEscrow(uint256 escrowId) private view returns (Escrow storage escrow) {
        if (escrowId >= nextEscrowId) revert EscrowNotFound(escrowId);
        escrow = _escrows[escrowId];
    }

    function _getFundedEscrowAndMilestone(uint256 escrowId, uint256 milestoneId)
        private
        view
        returns (Escrow storage escrow, Milestone storage milestone)
    {
        escrow = _getEscrow(escrowId);
        _requireEscrowStatus(escrow.status, EscrowStatus.Funded);
        if (milestoneId >= escrow.milestoneCount) revert MilestoneNotFound(escrowId, milestoneId);
        milestone = _milestones[escrowId][milestoneId];
    }

    function _settleMilestone(
        Escrow storage escrow,
        Milestone storage milestone,
        MilestoneStatus newStatus,
        uint128 providerAmount,
        uint128 clientAmount
    ) private returns (bool completed) {
        uint128 amount = milestone.amount;
        address token = escrow.token;

        milestone.status = newStatus;
        milestone.statusChangedAt = SafeCast.toUint64(block.timestamp);

        escrow.remainingBalance -= amount;
        totalLocked[token] -= amount;
        totalClaimable[token] += amount;

        if (providerAmount > 0) claimableBalances[escrow.provider][token] += providerAmount;
        if (clientAmount > 0) claimableBalances[escrow.client][token] += clientAmount;

        uint8 settled = escrow.settledCount + 1;
        escrow.settledCount = settled;
        if (settled == escrow.milestoneCount) {
            escrow.status = EscrowStatus.Completed;
            completed = true;
        }
    }

    function _requireCaller(address expected) private view {
        if (msg.sender != expected) revert UnauthorizedCaller(msg.sender, expected);
    }

    function _requireEscrowStatus(EscrowStatus current, EscrowStatus expected) private pure {
        if (current != expected) revert InvalidEscrowStatus(current, expected);
    }

    function _requireMilestoneStatus(MilestoneStatus current, MilestoneStatus expected) private pure {
        if (current != expected) revert InvalidMilestoneStatus(current);
    }
}
