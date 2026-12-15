// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";
import {SafeCast} from "@openzeppelin/contracts/utils/math/SafeCast.sol";
import {ReentrancyGuardTransient} from "@openzeppelin/contracts/utils/ReentrancyGuardTransient.sol";
import {MilestoneEscrowVault} from "../../src/MilestoneEscrowVault.sol";
import {IMilestoneEscrowVault} from "../../src/interfaces/IMilestoneEscrowVault.sol";
import {MockERC20} from "../mocks/MockERC20.sol";
import {MockFeeOnTransferERC20} from "../mocks/MockFeeOnTransferERC20.sol";
import {MaliciousReentrantReceiver} from "../mocks/MaliciousReentrantReceiver.sol";

contract MilestoneEscrowVaultTest is Test {
    MilestoneEscrowVault internal vault;
    MockERC20 internal usdc;
    MockERC20 internal weth;
    MockFeeOnTransferERC20 internal feeToken;

    address internal client = makeAddr("client");
    address internal provider = makeAddr("provider");
    address internal arbiter = makeAddr("arbiter");
    address internal stranger = makeAddr("stranger");

    uint64 internal constant DEFAULT_DELIVERY = 7 days;
    uint64 internal constant DEFAULT_REVIEW = 3 days;
    uint64 internal constant DEFAULT_ARBITRATION = 5 days;
    bytes32 internal constant DELIVERABLE_1 = keccak256("ipfs://QmMilestone1");
    bytes32 internal constant DELIVERABLE_2 = keccak256("ipfs://QmMilestone2");

    function setUp() public {
        vault = new MilestoneEscrowVault();
        usdc = new MockERC20("USD Coin", "USDC", 6);
        weth = new MockERC20("Wrapped Ether", "WETH", 18);
        feeToken = new MockFeeOnTransferERC20();

        vm.deal(client, 1_000 ether);
        vm.deal(provider, 10 ether);
        vm.deal(stranger, 10 ether);

        usdc.mint(client, 1_000_000e6);
        weth.mint(client, 1_000 ether);
        feeToken.mint(client, 1_000 ether);
    }

    /*//////////////////////////////////////////////////////////////
                            HELPERS
    //////////////////////////////////////////////////////////////*/

    function _twoMilestonesETH() internal pure returns (IMilestoneEscrowVault.MilestoneInput[] memory m) {
        m = new IMilestoneEscrowVault.MilestoneInput[](2);
        m[0] = IMilestoneEscrowVault.MilestoneInput({amount: 1 ether, deliveryWindow: DEFAULT_DELIVERY});
        m[1] = IMilestoneEscrowVault.MilestoneInput({amount: 2 ether, deliveryWindow: 14 days});
    }

    function _singleMilestone(uint128 amount, uint64 deliveryWindow)
        internal
        pure
        returns (IMilestoneEscrowVault.MilestoneInput[] memory m)
    {
        m = new IMilestoneEscrowVault.MilestoneInput[](1);
        m[0] = IMilestoneEscrowVault.MilestoneInput({amount: amount, deliveryWindow: deliveryWindow});
    }

    function _createAcceptFundETH(IMilestoneEscrowVault.MilestoneInput[] memory m)
        internal
        returns (uint256 escrowId, uint128 total)
    {
        for (uint256 i = 0; i < m.length; ++i) {
            total += m[i].amount;
        }
        vm.prank(client);
        escrowId = vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);
        vm.prank(provider);
        vault.acceptEscrow(escrowId);
        vm.prank(client);
        vault.fundEscrow{value: total}(escrowId);
    }

    function _createAcceptFundERC20(address token, IMilestoneEscrowVault.MilestoneInput[] memory m)
        internal
        returns (uint256 escrowId, uint128 total)
    {
        for (uint256 i = 0; i < m.length; ++i) {
            total += m[i].amount;
        }
        vm.prank(client);
        escrowId = vault.createEscrow(provider, arbiter, token, DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);
        vm.prank(provider);
        vault.acceptEscrow(escrowId);
        vm.startPrank(client);
        MockERC20(token).approve(address(vault), total);
        vault.fundEscrow(escrowId);
        vm.stopPrank();
    }

    /*//////////////////////////////////////////////////////////////
                      CREATION & VALIDATION TESTS
    //////////////////////////////////////////////////////////////*/

    function test_CreateEscrow_ETH_AndViewGetters() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = _twoMilestonesETH();

        vm.expectEmit(true, true, true, true);
        emit IMilestoneEscrowVault.EscrowCreated(
            0, client, provider, arbiter, address(0), 3 ether, DEFAULT_REVIEW, DEFAULT_ARBITRATION, 2
        );

        vm.prank(client);
        uint256 escrowId = vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);
        assertEq(escrowId, 0);
        assertEq(vault.nextEscrowId(), 1);

        IMilestoneEscrowVault.Escrow memory e = vault.getEscrow(escrowId);
        assertEq(e.client, client);
        assertEq(e.provider, provider);
        assertEq(e.arbiter, arbiter);
        assertEq(e.token, address(0));
        assertEq(e.totalAmount, 3 ether);
        assertEq(e.remainingBalance, 0);
        assertEq(e.fundedAt, 0);
        assertEq(e.reviewWindow, DEFAULT_REVIEW);
        assertEq(e.arbitrationWindow, DEFAULT_ARBITRATION);
        assertEq(uint8(e.status), uint8(IMilestoneEscrowVault.EscrowStatus.Created));
        assertEq(e.milestoneCount, 2);
        assertEq(e.settledCount, 0);

        IMilestoneEscrowVault.Milestone[] memory list = vault.getMilestones(escrowId);
        assertEq(list.length, 2);
        assertEq(list[0].amount, 1 ether);
        assertEq(list[1].amount, 2 ether);
        assertEq(list[0].deliveryWindow, DEFAULT_DELIVERY);
        assertEq(list[1].deliveryWindow, 14 days);
        assertEq(vault.getMilestone(escrowId, 1).amount, 2 ether);
    }

    function test_CreateEscrow_ExactMinMaxBounds() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = new IMilestoneEscrowVault.MilestoneInput[](20);
        for (uint256 i = 0; i < 20; ++i) {
            m[i] = IMilestoneEscrowVault.MilestoneInput({amount: 1 wei, deliveryWindow: i % 2 == 0 ? 1 days : 180 days});
        }

        vm.prank(client);
        uint256 id1 = vault.createEscrow(provider, arbiter, address(usdc), 1 days, 3 days, m);
        assertEq(vault.getEscrow(id1).milestoneCount, 20);

        vm.prank(client);
        uint256 id2 = vault.createEscrow(provider, arbiter, address(weth), 30 days, 30 days, m);
        assertEq(vault.getEscrow(id2).reviewWindow, 30 days);
        assertEq(vault.getEscrow(id2).arbitrationWindow, 30 days);
    }

    function test_CreateEscrow_Revert_RoleAndTokenValidation() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = _singleMilestone(1 ether, DEFAULT_DELIVERY);

        vm.startPrank(client);
        vm.expectRevert(IMilestoneEscrowVault.ZeroAddress.selector);
        vault.createEscrow(address(0), arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);

        vm.expectRevert(IMilestoneEscrowVault.ZeroAddress.selector);
        vault.createEscrow(provider, address(0), address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);

        vm.expectRevert(IMilestoneEscrowVault.DuplicateRole.selector);
        vault.createEscrow(client, arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);

        vm.expectRevert(IMilestoneEscrowVault.DuplicateRole.selector);
        vault.createEscrow(provider, client, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);

        vm.expectRevert(IMilestoneEscrowVault.DuplicateRole.selector);
        vault.createEscrow(provider, provider, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);

        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.InvalidTokenContract.selector, stranger));
        vault.createEscrow(provider, arbiter, stranger, DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);
        vm.stopPrank();
    }

    function test_CreateEscrow_Revert_WindowsMilestonesAndOverflow() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = _singleMilestone(1 ether, DEFAULT_DELIVERY);

        vm.startPrank(client);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.InvalidReviewWindow.selector, 1 days - 1));
        vault.createEscrow(provider, arbiter, address(0), 1 days - 1, DEFAULT_ARBITRATION, m);

        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.InvalidReviewWindow.selector, 30 days + 1));
        vault.createEscrow(provider, arbiter, address(0), 30 days + 1, DEFAULT_ARBITRATION, m);

        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.InvalidArbitrationWindow.selector, 3 days - 1));
        vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, 3 days - 1, m);

        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.InvalidArbitrationWindow.selector, 30 days + 1));
        vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, 30 days + 1, m);

        IMilestoneEscrowVault.MilestoneInput[] memory empty = new IMilestoneEscrowVault.MilestoneInput[](0);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.InvalidMilestoneCount.selector, 0));
        vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, empty);

        IMilestoneEscrowVault.MilestoneInput[] memory tooMany = new IMilestoneEscrowVault.MilestoneInput[](21);
        for (uint256 i = 0; i < 21; ++i) {
            tooMany[i] = IMilestoneEscrowVault.MilestoneInput({amount: 1, deliveryWindow: DEFAULT_DELIVERY});
        }
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.InvalidMilestoneCount.selector, 21));
        vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, tooMany);

        IMilestoneEscrowVault.MilestoneInput[] memory zeroAmt = _singleMilestone(0, DEFAULT_DELIVERY);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.ZeroMilestoneAmount.selector, 0));
        vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, zeroAmt);

        IMilestoneEscrowVault.MilestoneInput[] memory badDel1 = _singleMilestone(1, 1 days - 1);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.InvalidDeliveryWindow.selector, 1 days - 1));
        vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, badDel1);

        IMilestoneEscrowVault.MilestoneInput[] memory badDel2 = _singleMilestone(1, 180 days + 1);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.InvalidDeliveryWindow.selector, 180 days + 1));
        vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, badDel2);

        IMilestoneEscrowVault.MilestoneInput[] memory overflowM = new IMilestoneEscrowVault.MilestoneInput[](2);
        overflowM[0] = IMilestoneEscrowVault.MilestoneInput({amount: type(uint128).max, deliveryWindow: 1 days});
        overflowM[1] = IMilestoneEscrowVault.MilestoneInput({amount: 1, deliveryWindow: 1 days});
        vm.expectRevert(
            abi.encodeWithSelector(
                SafeCast.SafeCastOverflowedUintDowncast.selector, uint8(128), uint256(type(uint128).max) + 1
            )
        );
        vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, overflowM);
        vm.stopPrank();
    }

    function test_ViewGetters_RevertOnMissingIds() public {
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.EscrowNotFound.selector, 99));
        vault.getEscrow(99);

        IMilestoneEscrowVault.MilestoneInput[] memory m = _singleMilestone(1 ether, DEFAULT_DELIVERY);
        vm.prank(client);
        uint256 escrowId = vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);

        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.MilestoneNotFound.selector, escrowId, 1));
        vault.getMilestone(escrowId, 1);
    }

    /*//////////////////////////////////////////////////////////////
                     ACCEPT / CANCEL / FUND TESTS
    //////////////////////////////////////////////////////////////*/

    function test_AcceptCancelAndFund_StateGuards() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = _twoMilestonesETH();
        vm.prank(client);
        uint256 id1 = vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);

        // Stranger cannot accept
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.UnauthorizedCaller.selector, stranger, provider));
        vault.acceptEscrow(id1);

        // Client cannot fund before accept
        vm.prank(client);
        vm.expectRevert(
            abi.encodeWithSelector(
                IMilestoneEscrowVault.InvalidEscrowStatus.selector,
                IMilestoneEscrowVault.EscrowStatus.Created,
                IMilestoneEscrowVault.EscrowStatus.Accepted
            )
        );
        vault.fundEscrow{value: 3 ether}(id1);

        // Client can cancel in Created
        vm.prank(client);
        vm.expectEmit(true, true, false, false);
        emit IMilestoneEscrowVault.EscrowCancelled(id1, client);
        vault.cancelEscrow(id1);
        assertEq(uint8(vault.getEscrow(id1).status), uint8(IMilestoneEscrowVault.EscrowStatus.Cancelled));

        // Cannot accept or cancel a Cancelled escrow
        vm.prank(provider);
        vm.expectRevert(
            abi.encodeWithSelector(
                IMilestoneEscrowVault.InvalidEscrowStatus.selector,
                IMilestoneEscrowVault.EscrowStatus.Cancelled,
                IMilestoneEscrowVault.EscrowStatus.Created
            )
        );
        vault.acceptEscrow(id1);

        vm.prank(client);
        vm.expectRevert(
            abi.encodeWithSelector(
                IMilestoneEscrowVault.InvalidEscrowStatusForCancel.selector,
                IMilestoneEscrowVault.EscrowStatus.Cancelled
            )
        );
        vault.cancelEscrow(id1);

        // Create second escrow, accept, then cancel in Accepted
        vm.prank(client);
        uint256 id2 = vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);
        vm.prank(provider);
        vm.expectEmit(true, true, false, false);
        emit IMilestoneEscrowVault.EscrowAccepted(id2, provider);
        vault.acceptEscrow(id2);

        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.UnauthorizedCaller.selector, stranger, client));
        vault.cancelEscrow(id2);

        vm.prank(client);
        vault.cancelEscrow(id2);
        assertEq(uint8(vault.getEscrow(id2).status), uint8(IMilestoneEscrowVault.EscrowStatus.Cancelled));
    }

    function test_FundEscrow_ETH_ExactValueAndCancelBlocked() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = _twoMilestonesETH();
        vm.prank(client);
        uint256 escrowId = vault.createEscrow(provider, arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);
        vm.prank(provider);
        vault.acceptEscrow(escrowId);

        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.InvalidMsgValue.selector, 2 ether, 3 ether));
        vault.fundEscrow{value: 2 ether}(escrowId);

        vm.prank(client);
        vm.expectEmit(true, true, true, true);
        emit IMilestoneEscrowVault.EscrowFunded(escrowId, client, address(0), 3 ether, uint64(block.timestamp));
        vault.fundEscrow{value: 3 ether}(escrowId);

        assertEq(vault.totalLocked(address(0)), 3 ether);
        assertEq(vault.getEscrow(escrowId).remainingBalance, 3 ether);

        vm.prank(client);
        vm.expectRevert(
            abi.encodeWithSelector(
                IMilestoneEscrowVault.InvalidEscrowStatusForCancel.selector, IMilestoneEscrowVault.EscrowStatus.Funded
            )
        );
        vault.cancelEscrow(escrowId);
    }

    function test_FundEscrow_ERC20_6And18Decimals_AndFeeOnTransferRejected() public {
        // 6-decimal USDC
        IMilestoneEscrowVault.MilestoneInput[] memory usdcM = _singleMilestone(1_500e6, DEFAULT_DELIVERY);
        (uint256 usdcId,) = _createAcceptFundERC20(address(usdc), usdcM);
        assertEq(vault.totalLocked(address(usdc)), 1_500e6);
        assertEq(usdc.balanceOf(address(vault)), 1_500e6);

        // Sending ETH when funding ERC20 reverts
        IMilestoneEscrowVault.MilestoneInput[] memory wethM = _singleMilestone(2 ether, DEFAULT_DELIVERY);
        vm.prank(client);
        uint256 wethId =
            vault.createEscrow(provider, arbiter, address(weth), DEFAULT_REVIEW, DEFAULT_ARBITRATION, wethM);
        vm.prank(provider);
        vault.acceptEscrow(wethId);
        vm.startPrank(client);
        weth.approve(address(vault), 2 ether);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.UnexpectedEthValue.selector, 1 wei));
        vault.fundEscrow{value: 1 wei}(wethId);
        vault.fundEscrow(wethId);
        vm.stopPrank();
        assertEq(vault.totalLocked(address(weth)), 2 ether);

        // Fee-on-transfer ERC20 rejected via exact balance-diff check
        IMilestoneEscrowVault.MilestoneInput[] memory feeM = _singleMilestone(100 ether, DEFAULT_DELIVERY);
        vm.prank(client);
        uint256 feeId =
            vault.createEscrow(provider, arbiter, address(feeToken), DEFAULT_REVIEW, DEFAULT_ARBITRATION, feeM);
        vm.prank(provider);
        vault.acceptEscrow(feeId);
        vm.startPrank(client);
        feeToken.approve(address(vault), 100 ether);
        vm.expectRevert(
            abi.encodeWithSelector(IMilestoneEscrowVault.FeeOnTransferNotSupported.selector, 99 ether, 100 ether)
        );
        vault.fundEscrow(feeId);
        vm.stopPrank();
        assertEq(vault.totalLocked(address(feeToken)), 0);
        assertEq(uint8(vault.getEscrow(feeId).status), uint8(IMilestoneEscrowVault.EscrowStatus.Accepted));
        assertEq(usdcId, 0);
    }

    /*//////////////////////////////////////////////////////////////
                SUBMIT / APPROVE / TIMEOUT / REFUND TESTS
    //////////////////////////////////////////////////////////////*/

    function test_SubmitAndApprove_EvenAfterReviewExpiry_CompletesEscrow() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = _twoMilestonesETH();
        (uint256 escrowId,) = _createAcceptFundETH(m);

        // Empty hash rejected
        vm.prank(provider);
        vm.expectRevert(IMilestoneEscrowVault.EmptyDeliverableHash.selector);
        vault.submitMilestone(escrowId, 0, bytes32(0));

        // Submit at deliveryWindow - 1 succeeds
        vm.warp(block.timestamp + DEFAULT_DELIVERY - 1);
        vm.prank(provider);
        vm.expectEmit(true, true, false, true);
        emit IMilestoneEscrowVault.MilestoneSubmitted(escrowId, 0, DELIVERABLE_1);
        vault.submitMilestone(escrowId, 0, DELIVERABLE_1);

        // Approve even AFTER reviewWindow expiry succeeds
        vm.warp(block.timestamp + DEFAULT_REVIEW + 10 days);
        vm.prank(client);
        vm.expectEmit(true, true, false, true);
        emit IMilestoneEscrowVault.MilestoneApproved(escrowId, 0, 1 ether);
        vault.approveMilestone(escrowId, 0);

        assertEq(vault.claimableBalances(provider, address(0)), 1 ether);
        assertEq(vault.totalLocked(address(0)), 2 ether);
        assertEq(vault.totalClaimable(address(0)), 1 ether);
        assertEq(uint8(vault.getEscrow(escrowId).status), uint8(IMilestoneEscrowVault.EscrowStatus.Funded));

        // Second milestone within its 14-day deliveryWindow (wait: we warped 7d - 1 + 3d + 10d = 20d > 14d!)
        // Check that submitting after 14 days reverts with DeadlinePassed
        uint256 deadline = vault.getEscrow(escrowId).fundedAt + 14 days;
        vm.prank(provider);
        vm.expectRevert(
            abi.encodeWithSelector(IMilestoneEscrowVault.DeadlinePassed.selector, block.timestamp, deadline)
        );
        vault.submitMilestone(escrowId, 1, DELIVERABLE_2);

        // Client refunds expired second milestone, completing escrow
        vm.prank(client);
        vm.expectEmit(true, true, false, true);
        emit IMilestoneEscrowVault.MilestoneExpiredRefunded(escrowId, 1, 2 ether);
        vm.expectEmit(true, false, false, false);
        emit IMilestoneEscrowVault.EscrowCompleted(escrowId);
        vault.refundExpiredMilestone(escrowId, 1);

        IMilestoneEscrowVault.Escrow memory done = vault.getEscrow(escrowId);
        assertEq(uint8(done.status), uint8(IMilestoneEscrowVault.EscrowStatus.Completed));
        assertEq(done.remainingBalance, 0);
        assertEq(done.settledCount, 2);
        assertEq(vault.totalLocked(address(0)), 0);
        assertEq(vault.totalClaimable(address(0)), 3 ether);
        assertEq(vault.claimableBalances(provider, address(0)), 1 ether);
        assertEq(vault.claimableBalances(client, address(0)), 2 ether);
    }

    function test_Submit_RevertAtExactDeliveryDeadline() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = _singleMilestone(1 ether, DEFAULT_DELIVERY);
        (uint256 escrowId,) = _createAcceptFundETH(m);

        uint256 deadline = block.timestamp + DEFAULT_DELIVERY;
        vm.warp(deadline);

        vm.prank(provider);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.DeadlinePassed.selector, deadline, deadline));
        vault.submitMilestone(escrowId, 0, DELIVERABLE_1);
    }

    function test_ClaimTimedOutMilestone_ExactBoundary() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = _singleMilestone(500e6, DEFAULT_DELIVERY);
        (uint256 escrowId,) = _createAcceptFundERC20(address(usdc), m);

        vm.prank(provider);
        vault.submitMilestone(escrowId, 0, DELIVERABLE_1);
        uint256 reviewDeadline = block.timestamp + DEFAULT_REVIEW;

        // 1 second before deadline reverts
        vm.warp(reviewDeadline - 1);
        vm.prank(provider);
        vm.expectRevert(
            abi.encodeWithSelector(
                IMilestoneEscrowVault.DeadlineNotReached.selector, reviewDeadline - 1, reviewDeadline
            )
        );
        vault.claimTimedOutMilestone(escrowId, 0);

        // At exact deadline succeeds
        vm.warp(reviewDeadline);
        vm.prank(provider);
        vm.expectEmit(true, true, false, true);
        emit IMilestoneEscrowVault.MilestoneTimedOut(escrowId, 0, 500e6);
        vm.expectEmit(true, false, false, false);
        emit IMilestoneEscrowVault.EscrowCompleted(escrowId);
        vault.claimTimedOutMilestone(escrowId, 0);

        assertEq(uint8(vault.getMilestone(escrowId, 0).status), uint8(IMilestoneEscrowVault.MilestoneStatus.TimedOut));
        assertEq(vault.claimableBalances(provider, address(usdc)), 500e6);

        // Provider withdraws USDC
        uint256 balBefore = usdc.balanceOf(provider);
        vm.prank(provider);
        vm.expectEmit(true, true, false, true);
        emit IMilestoneEscrowVault.Withdrawn(provider, address(usdc), 500e6);
        vault.withdraw(address(usdc));
        assertEq(usdc.balanceOf(provider) - balBefore, 500e6);
        assertEq(vault.totalClaimable(address(usdc)), 0);
    }

    function test_RefundExpiredMilestone_ExactBoundary() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = _singleMilestone(1 ether, DEFAULT_DELIVERY);
        (uint256 escrowId,) = _createAcceptFundETH(m);
        uint256 deliveryDeadline = block.timestamp + DEFAULT_DELIVERY;

        vm.warp(deliveryDeadline - 1);
        vm.prank(client);
        vm.expectRevert(
            abi.encodeWithSelector(
                IMilestoneEscrowVault.DeadlineNotReached.selector, deliveryDeadline - 1, deliveryDeadline
            )
        );
        vault.refundExpiredMilestone(escrowId, 0);

        vm.warp(deliveryDeadline);
        vm.prank(client);
        vault.refundExpiredMilestone(escrowId, 0);
        assertEq(vault.claimableBalances(client, address(0)), 1 ether);
    }

    /*//////////////////////////////////////////////////////////////
                      DISPUTE & ARBITRATION TESTS
    //////////////////////////////////////////////////////////////*/

    function test_RaiseDispute_RaceFreeBoundariesAndRoleChecks() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = _twoMilestonesETH();
        (uint256 escrowId,) = _createAcceptFundETH(m);
        uint256 fundedAt = block.timestamp;

        // Client cannot dispute Pending milestone
        vm.prank(client);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.UnauthorizedDisputeCaller.selector, client));
        vault.raiseDispute(escrowId, 0);

        // Provider cannot dispute Pending at exact deliveryDeadline (race-free against refundExpiredMilestone)
        vm.warp(fundedAt + DEFAULT_DELIVERY);
        vm.prank(provider);
        vm.expectRevert(
            abi.encodeWithSelector(
                IMilestoneEscrowVault.DeadlinePassed.selector, fundedAt + DEFAULT_DELIVERY, fundedAt + DEFAULT_DELIVERY
            )
        );
        vault.raiseDispute(escrowId, 0);

        // Submit milestone 1 (14 days window) before deadline
        vm.prank(provider);
        vault.submitMilestone(escrowId, 1, DELIVERABLE_2);
        uint256 reviewDeadline = block.timestamp + DEFAULT_REVIEW;

        // Provider cannot dispute Submitted milestone
        vm.prank(provider);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.UnauthorizedDisputeCaller.selector, provider));
        vault.raiseDispute(escrowId, 1);

        // Client cannot dispute Submitted at exact reviewDeadline (race-free against claimTimedOutMilestone)
        vm.warp(reviewDeadline);
        vm.prank(client);
        vm.expectRevert(
            abi.encodeWithSelector(IMilestoneEscrowVault.DeadlinePassed.selector, reviewDeadline, reviewDeadline)
        );
        vault.raiseDispute(escrowId, 1);
    }

    function test_ResolveDispute_WithinWindow_AndDeadlineGuard() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = _singleMilestone(1 ether + 1 wei, DEFAULT_DELIVERY);
        (uint256 escrowId,) = _createAcceptFundETH(m);

        vm.prank(provider);
        vault.submitMilestone(escrowId, 0, DELIVERABLE_1);

        vm.prank(client);
        vm.expectEmit(true, true, true, false);
        emit IMilestoneEscrowVault.DisputeRaised(escrowId, 0, client);
        vault.raiseDispute(escrowId, 0);
        uint256 arbDeadline = block.timestamp + DEFAULT_ARBITRATION;

        // Non-arbiter cannot resolve
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.UnauthorizedCaller.selector, stranger, arbiter));
        vault.resolveDispute(escrowId, 0, 0.5 ether);

        // Cannot award more than milestone amount
        vm.prank(arbiter);
        vm.expectRevert(
            abi.encodeWithSelector(IMilestoneEscrowVault.InvalidResolutionAmount.selector, 2 ether, 1 ether + 1 wei)
        );
        vault.resolveDispute(escrowId, 0, 2 ether);

        // Cannot resolve at exact arbitrationDeadline
        vm.warp(arbDeadline);
        vm.prank(arbiter);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.DeadlinePassed.selector, arbDeadline, arbDeadline));
        vault.resolveDispute(escrowId, 0, 0.5 ether);

        // Rewind 1 second before deadline and resolve with odd split (zero dust)
        vm.warp(arbDeadline - 1);
        vm.prank(arbiter);
        vm.expectEmit(true, true, false, true);
        emit IMilestoneEscrowVault.DisputeResolved(escrowId, 0, 0.4 ether, 0.6 ether + 1 wei);
        vm.expectEmit(true, false, false, false);
        emit IMilestoneEscrowVault.EscrowCompleted(escrowId);
        vault.resolveDispute(escrowId, 0, 0.4 ether);

        assertEq(vault.claimableBalances(provider, address(0)), 0.4 ether);
        assertEq(vault.claimableBalances(client, address(0)), 0.6 ether + 1 wei);
        assertEq(vault.totalClaimable(address(0)), 1 ether + 1 wei);
    }

    function test_ClaimStaleDispute_WorkAwareFallback() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = new IMilestoneEscrowVault.MilestoneInput[](2);
        m[0] = IMilestoneEscrowVault.MilestoneInput({amount: 1 ether, deliveryWindow: DEFAULT_DELIVERY});
        m[1] = IMilestoneEscrowVault.MilestoneInput({amount: 1 ether + 1 wei, deliveryWindow: DEFAULT_DELIVERY});
        (uint256 escrowId,) = _createAcceptFundETH(m);

        // Milestone 0: provider disputes while Pending (deliverableHash == 0)
        vm.prank(provider);
        vault.raiseDispute(escrowId, 0);

        // Milestone 1: provider submits work, then client disputes (deliverableHash != 0)
        vm.prank(provider);
        vault.submitMilestone(escrowId, 1, DELIVERABLE_2);
        vm.prank(client);
        vault.raiseDispute(escrowId, 1);

        uint256 arbDeadline = block.timestamp + DEFAULT_ARBITRATION;

        // Cannot claim stale dispute 1 second early
        vm.warp(arbDeadline - 1);
        vm.prank(client);
        vm.expectRevert(
            abi.encodeWithSelector(IMilestoneEscrowVault.DeadlineNotReached.selector, arbDeadline - 1, arbDeadline)
        );
        vault.claimStaleDispute(escrowId, 0);

        // Arbiter or stranger cannot claim stale dispute
        vm.warp(arbDeadline);
        vm.prank(arbiter);
        vm.expectRevert(abi.encodeWithSelector(IMilestoneEscrowVault.UnauthorizedDisputeCaller.selector, arbiter));
        vault.claimStaleDispute(escrowId, 0);

        // Milestone 0 undelivered -> 0% provider, 100% client
        vm.prank(client);
        vm.expectEmit(true, true, false, true);
        emit IMilestoneEscrowVault.StaleDisputeClaimed(escrowId, 0, 0, 1 ether);
        vault.claimStaleDispute(escrowId, 0);
        assertEq(vault.claimableBalances(provider, address(0)), 0);
        assertEq(vault.claimableBalances(client, address(0)), 1 ether);

        // Milestone 1 delivered (odd amount) -> 50/50 split (zero dust: floor(n/2) to provider, remainder to client)
        uint128 oddAmount = 1 ether + 1 wei;
        uint128 expectedProvider = oddAmount / 2;
        uint128 expectedClient = oddAmount - expectedProvider;
        vm.prank(provider);
        vm.expectEmit(true, true, false, true);
        emit IMilestoneEscrowVault.StaleDisputeClaimed(escrowId, 1, expectedProvider, expectedClient);
        vm.expectEmit(true, false, false, false);
        emit IMilestoneEscrowVault.EscrowCompleted(escrowId);
        vault.claimStaleDispute(escrowId, 1);

        assertEq(vault.claimableBalances(provider, address(0)), expectedProvider);
        assertEq(vault.claimableBalances(client, address(0)), 1 ether + expectedClient);
        assertEq(vault.totalClaimable(address(0)), 2 ether + 1 wei);
    }

    /*//////////////////////////////////////////////////////////////
                    REENTRANCY & PULL-PAYMENT TESTS
    //////////////////////////////////////////////////////////////*/

    function test_Withdraw_ReentrancyBlockedAndDoSIsolated() public {
        MaliciousReentrantReceiver attacker = new MaliciousReentrantReceiver(vault);
        attacker.setMode(MaliciousReentrantReceiver.Mode.ReenterAndSwallow);

        IMilestoneEscrowVault.MilestoneInput[] memory m = new IMilestoneEscrowVault.MilestoneInput[](2);
        m[0] = IMilestoneEscrowVault.MilestoneInput({amount: 1 ether, deliveryWindow: DEFAULT_DELIVERY});
        m[1] = IMilestoneEscrowVault.MilestoneInput({amount: 2 ether, deliveryWindow: DEFAULT_DELIVERY});

        vm.prank(client);
        uint256 escrowId =
            vault.createEscrow(address(attacker), arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);
        attacker.accept(escrowId);
        vm.prank(client);
        vault.fundEscrow{value: 3 ether}(escrowId);

        // Milestone 0 delivered and approved -> 1 ETH claimable by attacker
        attacker.submitWork(escrowId, 0, DELIVERABLE_1);
        vm.prank(client);
        vault.approveMilestone(escrowId, 0);

        // Milestone 1 expires -> 2 ETH claimable by client
        vm.warp(block.timestamp + DEFAULT_DELIVERY);
        vm.prank(client);
        vault.refundExpiredMilestone(escrowId, 1);

        // Attacker attempts reentrancy during withdraw; transient guard blocks it
        attacker.attackWithdrawEth();
        assertEq(attacker.reentryAttempts(), 1);
        assertFalse(attacker.reentrySucceeded());
        assertEq(
            attacker.lastRevertData(),
            abi.encodeWithSelector(ReentrancyGuardTransient.ReentrancyGuardReentrantCall.selector)
        );
        assertEq(address(attacker).balance, 1 ether);
        assertEq(vault.claimableBalances(address(attacker), address(0)), 0);
        assertEq(vault.totalClaimable(address(0)), 2 ether);

        // Second withdraw reverts with NothingToWithdraw
        vm.expectRevert(IMilestoneEscrowVault.NothingToWithdraw.selector);
        attacker.attackWithdrawEth();

        // Client still withdraws cleanly (pull-payment DoS isolation)
        uint256 clientBefore = client.balance;
        vm.prank(client);
        vault.withdraw(address(0));
        assertEq(client.balance - clientBefore, 2 ether);
        assertEq(vault.totalClaimable(address(0)), 0);
    }

    function test_Withdraw_RevertingReceiverRollsBackCleanly() public {
        MaliciousReentrantReceiver rejectingProvider = new MaliciousReentrantReceiver(vault);
        rejectingProvider.setMode(MaliciousReentrantReceiver.Mode.RejectEth);

        IMilestoneEscrowVault.MilestoneInput[] memory m = _singleMilestone(1 ether, DEFAULT_DELIVERY);
        vm.prank(client);
        uint256 escrowId =
            vault.createEscrow(address(rejectingProvider), arbiter, address(0), DEFAULT_REVIEW, DEFAULT_ARBITRATION, m);
        rejectingProvider.accept(escrowId);
        vm.prank(client);
        vault.fundEscrow{value: 1 ether}(escrowId);

        rejectingProvider.submitWork(escrowId, 0, DELIVERABLE_1);
        vm.prank(client);
        vault.approveMilestone(escrowId, 0);

        vm.expectRevert(IMilestoneEscrowVault.EthTransferFailed.selector);
        rejectingProvider.attackWithdrawEth();

        // Accounting intact after revert
        assertEq(vault.claimableBalances(address(rejectingProvider), address(0)), 1 ether);
        assertEq(vault.totalClaimable(address(0)), 1 ether);
    }

    function test_InvalidMilestoneStatusGuards_AndExtremeResolutions() public {
        IMilestoneEscrowVault.MilestoneInput[] memory m = new IMilestoneEscrowVault.MilestoneInput[](3);
        m[0] = IMilestoneEscrowVault.MilestoneInput({amount: 1 ether, deliveryWindow: DEFAULT_DELIVERY});
        m[1] = IMilestoneEscrowVault.MilestoneInput({amount: 1 ether, deliveryWindow: DEFAULT_DELIVERY});
        m[2] = IMilestoneEscrowVault.MilestoneInput({amount: 1 ether, deliveryWindow: DEFAULT_DELIVERY});
        (uint256 escrowId,) = _createAcceptFundETH(m);

        // Cannot approve a Pending milestone
        vm.prank(client);
        vm.expectRevert(
            abi.encodeWithSelector(
                IMilestoneEscrowVault.InvalidMilestoneStatus.selector, IMilestoneEscrowVault.MilestoneStatus.Pending
            )
        );
        vault.approveMilestone(escrowId, 0);

        // Submit milestone 0; cannot refund Submitted milestone or raiseDispute on Disputed/Approved
        vm.prank(provider);
        vault.submitMilestone(escrowId, 0, DELIVERABLE_1);
        vm.prank(client);
        vault.approveMilestone(escrowId, 0);

        vm.prank(client);
        vm.expectRevert(
            abi.encodeWithSelector(
                IMilestoneEscrowVault.InvalidMilestoneStatus.selector, IMilestoneEscrowVault.MilestoneStatus.Approved
            )
        );
        vault.raiseDispute(escrowId, 0);

        // Milestone 1: dispute while Pending and resolve 0% to provider (100% to client)
        vm.prank(provider);
        vault.raiseDispute(escrowId, 1);
        vm.prank(arbiter);
        vault.resolveDispute(escrowId, 1, 0);
        assertEq(vault.claimableBalances(client, address(0)), 1 ether);

        // Milestone 2: dispute while Submitted and resolve 100% to provider (0% to client)
        vm.prank(provider);
        vault.submitMilestone(escrowId, 2, DELIVERABLE_2);
        vm.prank(client);
        vault.raiseDispute(escrowId, 2);
        vm.prank(arbiter);
        vault.resolveDispute(escrowId, 2, 1 ether);

        assertEq(uint8(vault.getEscrow(escrowId).status), uint8(IMilestoneEscrowVault.EscrowStatus.Completed));
        assertEq(vault.claimableBalances(provider, address(0)), 2 ether);
        assertEq(vault.claimableBalances(client, address(0)), 1 ether);
    }

    /*//////////////////////////////////////////////////////////////
                          STATELESS FUZZ TESTS
    //////////////////////////////////////////////////////////////*/

    function testFuzz_CreateAcceptFundApproveWithdrawETH(
        uint128 amount1,
        uint128 amount2,
        uint64 d1,
        uint64 d2,
        uint64 rWin,
        uint64 aWin
    ) public {
        amount1 = uint128(bound(amount1, 1, 100 ether));
        amount2 = uint128(bound(amount2, 1, 100 ether));
        d1 = uint64(bound(d1, 1 days, 180 days));
        d2 = uint64(bound(d2, 1 days, 180 days));
        rWin = uint64(bound(rWin, 1 days, 30 days));
        aWin = uint64(bound(aWin, 3 days, 30 days));

        uint256 total = uint256(amount1) + uint256(amount2);
        vm.deal(client, total);

        IMilestoneEscrowVault.MilestoneInput[] memory m = new IMilestoneEscrowVault.MilestoneInput[](2);
        m[0] = IMilestoneEscrowVault.MilestoneInput({amount: amount1, deliveryWindow: d1});
        m[1] = IMilestoneEscrowVault.MilestoneInput({amount: amount2, deliveryWindow: d2});

        vm.prank(client);
        uint256 escrowId = vault.createEscrow(provider, arbiter, address(0), rWin, aWin, m);
        vm.prank(provider);
        vault.acceptEscrow(escrowId);
        vm.prank(client);
        vault.fundEscrow{value: total}(escrowId);

        vm.prank(provider);
        vault.submitMilestone(escrowId, 0, DELIVERABLE_1);
        vm.prank(provider);
        vault.submitMilestone(escrowId, 1, DELIVERABLE_2);

        vm.prank(client);
        vault.approveMilestone(escrowId, 0);
        vm.prank(client);
        vault.approveMilestone(escrowId, 1);

        assertEq(uint8(vault.getEscrow(escrowId).status), uint8(IMilestoneEscrowVault.EscrowStatus.Completed));
        assertEq(vault.totalLocked(address(0)), 0);
        assertEq(vault.totalClaimable(address(0)), total);

        uint256 beforeBal = provider.balance;
        vm.prank(provider);
        vault.withdraw(address(0));
        assertEq(provider.balance - beforeBal, total);
        assertEq(vault.totalClaimable(address(0)), 0);
    }

    function testFuzz_ArbitrationSplitZeroDust(uint128 amount, uint128 providerShare) public {
        amount = uint128(bound(amount, 1, 100 ether));
        providerShare = uint128(bound(providerShare, 0, amount));

        vm.deal(client, amount);
        IMilestoneEscrowVault.MilestoneInput[] memory m = _singleMilestone(amount, DEFAULT_DELIVERY);
        (uint256 escrowId,) = _createAcceptFundETH(m);

        vm.prank(provider);
        vault.submitMilestone(escrowId, 0, DELIVERABLE_1);
        vm.prank(client);
        vault.raiseDispute(escrowId, 0);

        vm.prank(arbiter);
        vault.resolveDispute(escrowId, 0, providerShare);

        uint256 pBal = vault.claimableBalances(provider, address(0));
        uint256 cBal = vault.claimableBalances(client, address(0));
        assertEq(pBal, providerShare);
        assertEq(cBal, amount - providerShare);
        assertEq(pBal + cBal, amount);
        assertEq(vault.totalLocked(address(0)), 0);
    }

    function testFuzz_StaleDisputeWorkAwareSplit(uint128 amount, bool delivered) public {
        amount = uint128(bound(amount, 1, 100 ether));
        vm.deal(client, amount);

        IMilestoneEscrowVault.MilestoneInput[] memory m = _singleMilestone(amount, DEFAULT_DELIVERY);
        (uint256 escrowId,) = _createAcceptFundETH(m);

        if (delivered) {
            vm.prank(provider);
            vault.submitMilestone(escrowId, 0, DELIVERABLE_1);
            vm.prank(client);
            vault.raiseDispute(escrowId, 0);
        } else {
            vm.prank(provider);
            vault.raiseDispute(escrowId, 0);
        }

        vm.warp(block.timestamp + DEFAULT_ARBITRATION);
        vm.prank(client);
        vault.claimStaleDispute(escrowId, 0);

        uint256 expectedProvider = delivered ? amount / 2 : 0;
        uint256 expectedClient = amount - expectedProvider;
        assertEq(vault.claimableBalances(provider, address(0)), expectedProvider);
        assertEq(vault.claimableBalances(client, address(0)), expectedClient);
        assertEq(vault.totalClaimable(address(0)), amount);
    }
}
