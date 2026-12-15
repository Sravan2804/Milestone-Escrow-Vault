// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";
import {console2} from "forge-std/console2.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {MilestoneEscrowVault} from "../../src/MilestoneEscrowVault.sol";
import {IMilestoneEscrowVault} from "../../src/interfaces/IMilestoneEscrowVault.sol";
import {MockERC20} from "../mocks/MockERC20.sol";
import {Handler} from "./Handler.sol";

/// @notice Stateful invariant test suite verifying exact-sum accounting, vault solvency, and terminal state consistency.
contract SolvencyInvariantTest is StdInvariant, Test {
    MilestoneEscrowVault internal vault;
    MockERC20 internal usdc;
    MockERC20 internal weth;
    Handler internal handler;

    function setUp() public {
        vault = new MilestoneEscrowVault();
        usdc = new MockERC20("USD Coin", "USDC", 6);
        weth = new MockERC20("Wrapped Ether", "WETH", 18);
        handler = new Handler(vault, usdc, weth);

        targetContract(address(handler));
    }

    function invariant_ExactLockedSum() public view {
        address[] memory tokens = handler.getTokens();
        uint256 escrowCount = vault.nextEscrowId();

        for (uint256 t = 0; t < tokens.length; ++t) {
            address token = tokens[t];
            uint256 sumLocked = 0;
            for (uint256 i = 0; i < escrowCount; ++i) {
                IMilestoneEscrowVault.Escrow memory e = vault.getEscrow(i);
                if (e.token == token) {
                    sumLocked += e.remainingBalance;
                }
            }
            assertEq(vault.totalLocked(token), sumLocked, "totalLocked mismatch");
        }
    }

    function invariant_ExactClaimableSum() public view {
        address[] memory tokens = handler.getTokens();
        address[] memory actors = handler.getActors();

        for (uint256 t = 0; t < tokens.length; ++t) {
            address token = tokens[t];
            uint256 sumClaimable = 0;
            for (uint256 a = 0; a < actors.length; ++a) {
                sumClaimable += vault.claimableBalances(actors[a], token);
            }
            assertEq(vault.totalClaimable(token), sumClaimable, "totalClaimable mismatch");
        }
    }

    function invariant_VaultSolvency() public view {
        address[] memory tokens = handler.getTokens();

        for (uint256 t = 0; t < tokens.length; ++t) {
            address token = tokens[t];
            uint256 actualBalance =
                token == address(0) ? address(vault).balance : IERC20(token).balanceOf(address(vault));
            uint256 liabilities = vault.totalLocked(token) + vault.totalClaimable(token);
            assertGe(actualBalance, liabilities, "vault insolvent");
        }
    }

    function invariant_TerminalStateConsistency() public view {
        uint256 escrowCount = vault.nextEscrowId();

        for (uint256 i = 0; i < escrowCount; ++i) {
            IMilestoneEscrowVault.Escrow memory e = vault.getEscrow(i);
            assertLe(e.settledCount, e.milestoneCount, "settledCount > milestoneCount");

            if (e.status == IMilestoneEscrowVault.EscrowStatus.Completed) {
                assertEq(e.remainingBalance, 0, "completed escrow has remainingBalance");
                assertEq(e.settledCount, e.milestoneCount, "completed escrow not fully settled");
            } else if (
                e.status == IMilestoneEscrowVault.EscrowStatus.Created
                    || e.status == IMilestoneEscrowVault.EscrowStatus.Accepted
                    || e.status == IMilestoneEscrowVault.EscrowStatus.Cancelled
            ) {
                assertEq(e.remainingBalance, 0, "unfunded/cancelled escrow has remainingBalance");
            }
        }
    }

    function afterInvariant() public view {
        Handler.CallCounts memory c = handler.getCounts();
        console2.log("=== Invariant Call Summary ===");
        console2.log("create:", c.create);
        console2.log("accept:", c.accept);
        console2.log("cancel:", c.cancel);
        console2.log("fund:", c.fund);
        console2.log("submit:", c.submit);
        console2.log("approve:", c.approve);
        console2.log("timeout:", c.timeout);
        console2.log("refundExpired:", c.refundExpired);
        console2.log("dispute:", c.dispute);
        console2.log("resolve:", c.resolve);
        console2.log("staleDispute:", c.staleDispute);
        console2.log("withdraw:", c.withdraw);
        console2.log("warp:", c.warp);
        console2.log("donate:", c.donate);
    }
}
