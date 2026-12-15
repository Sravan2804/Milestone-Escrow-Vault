// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

/// @title IMilestoneEscrowVault
/// @notice Interface for the multi-asset, milestone-based escrow vault with bounded liveness clocks.
interface IMilestoneEscrowVault {
    /*//////////////////////////////////////////////////////////////
                                 ENUMS
    //////////////////////////////////////////////////////////////*/

    enum EscrowStatus {
        Created,
        Accepted,
        Funded,
        Completed,
        Cancelled
    }

    enum MilestoneStatus {
        Pending,
        Submitted,
        Approved,
        TimedOut,
        Disputed,
        Resolved
    }

    /*//////////////////////////////////////////////////////////////
                                STRUCTS
    //////////////////////////////////////////////////////////////*/

    struct MilestoneInput {
        uint128 amount;
        uint64 deliveryWindow;
    }

    struct Escrow {
        address client;
        uint64 reviewWindow;
        EscrowStatus status;
        uint8 milestoneCount;
        uint8 settledCount;
        address provider;
        uint64 arbitrationWindow;
        address arbiter;
        address token;
        uint64 fundedAt;
        uint128 totalAmount;
        uint128 remainingBalance;
    }

    struct Milestone {
        uint128 amount;
        MilestoneStatus status;
        uint64 statusChangedAt;
        uint64 deliveryWindow;
        bytes32 deliverableHash;
    }

    /*//////////////////////////////////////////////////////////////
                                 ERRORS
    //////////////////////////////////////////////////////////////*/

    error ZeroAddress();
    error DuplicateRole();
    error InvalidTokenContract(address token);
    error InvalidMilestoneCount(uint256 count);
    error ZeroMilestoneAmount(uint256 index);
    error InvalidDeliveryWindow(uint64 window);
    error InvalidReviewWindow(uint64 window);
    error InvalidArbitrationWindow(uint64 window);
    error EscrowNotFound(uint256 escrowId);
    error MilestoneNotFound(uint256 escrowId, uint256 milestoneId);
    error UnauthorizedCaller(address caller, address expected);
    error UnauthorizedDisputeCaller(address caller);
    error InvalidEscrowStatus(EscrowStatus current, EscrowStatus expected);
    error InvalidEscrowStatusForCancel(EscrowStatus current);
    error InvalidMilestoneStatus(MilestoneStatus current);
    error InvalidMsgValue(uint256 received, uint256 expected);
    error UnexpectedEthValue(uint256 received);
    error FeeOnTransferNotSupported(uint256 actualReceived, uint256 expected);
    error EmptyDeliverableHash();
    error DeadlineNotReached(uint256 currentTimestamp, uint256 deadline);
    error DeadlinePassed(uint256 currentTimestamp, uint256 deadline);
    error InvalidResolutionAmount(uint128 providerAmount, uint128 milestoneAmount);
    error NothingToWithdraw();
    error EthTransferFailed();

    /*//////////////////////////////////////////////////////////////
                                 EVENTS
    //////////////////////////////////////////////////////////////*/

    event EscrowCreated(
        uint256 indexed escrowId,
        address indexed client,
        address indexed provider,
        address arbiter,
        address token,
        uint128 totalAmount,
        uint64 reviewWindow,
        uint64 arbitrationWindow,
        uint8 milestoneCount
    );
    event EscrowAccepted(uint256 indexed escrowId, address indexed provider);
    event EscrowCancelled(uint256 indexed escrowId, address indexed client);
    event EscrowFunded(
        uint256 indexed escrowId, address indexed client, address indexed token, uint128 amount, uint64 fundedAt
    );
    event MilestoneSubmitted(uint256 indexed escrowId, uint256 indexed milestoneId, bytes32 deliverableHash);
    event MilestoneApproved(uint256 indexed escrowId, uint256 indexed milestoneId, uint128 amount);
    event MilestoneTimedOut(uint256 indexed escrowId, uint256 indexed milestoneId, uint128 amount);
    event MilestoneExpiredRefunded(uint256 indexed escrowId, uint256 indexed milestoneId, uint128 amount);
    event DisputeRaised(uint256 indexed escrowId, uint256 indexed milestoneId, address indexed raisedBy);
    event DisputeResolved(
        uint256 indexed escrowId, uint256 indexed milestoneId, uint128 providerAmount, uint128 clientAmount
    );
    event StaleDisputeClaimed(
        uint256 indexed escrowId, uint256 indexed milestoneId, uint128 providerAmount, uint128 clientAmount
    );
    event EscrowCompleted(uint256 indexed escrowId);
    event Withdrawn(address indexed account, address indexed token, uint256 amount);

    /*//////////////////////////////////////////////////////////////
                           EXTERNAL FUNCTIONS
    //////////////////////////////////////////////////////////////*/

    function createEscrow(
        address provider,
        address arbiter,
        address token,
        uint64 reviewWindow,
        uint64 arbitrationWindow,
        MilestoneInput[] calldata milestones
    ) external returns (uint256 escrowId);

    function acceptEscrow(uint256 escrowId) external;

    function cancelEscrow(uint256 escrowId) external;

    function fundEscrow(uint256 escrowId) external payable;

    function submitMilestone(uint256 escrowId, uint256 milestoneId, bytes32 deliverableHash) external;

    function approveMilestone(uint256 escrowId, uint256 milestoneId) external;

    function claimTimedOutMilestone(uint256 escrowId, uint256 milestoneId) external;

    function refundExpiredMilestone(uint256 escrowId, uint256 milestoneId) external;

    function raiseDispute(uint256 escrowId, uint256 milestoneId) external;

    function resolveDispute(uint256 escrowId, uint256 milestoneId, uint128 providerAmount) external;

    function claimStaleDispute(uint256 escrowId, uint256 milestoneId) external;

    function withdraw(address token) external;

    /*//////////////////////////////////////////////////////////////
                             VIEW FUNCTIONS
    //////////////////////////////////////////////////////////////*/

    function nextEscrowId() external view returns (uint256);

    function claimableBalances(address account, address token) external view returns (uint256);

    function totalLocked(address token) external view returns (uint256);

    function totalClaimable(address token) external view returns (uint256);

    function getEscrow(uint256 escrowId) external view returns (Escrow memory);

    function getMilestone(uint256 escrowId, uint256 milestoneId) external view returns (Milestone memory);

    function getMilestones(uint256 escrowId) external view returns (Milestone[] memory);
}
