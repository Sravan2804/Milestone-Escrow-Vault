// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {IMilestoneEscrowVault} from "../../src/interfaces/IMilestoneEscrowVault.sol";

/// @notice Attack mock for verifying ETH reentrancy protection and pull-payment DoS isolation.
contract MaliciousReentrantReceiver {
    enum Mode {
        ReenterAndSwallow,
        ReenterAndRevert,
        RejectEth
    }

    IMilestoneEscrowVault public immutable VAULT;
    Mode public mode;
    uint256 public reentryAttempts;
    bool public reentrySucceeded;
    bytes public lastRevertData;

    constructor(IMilestoneEscrowVault vault_) {
        VAULT = vault_;
    }

    function setMode(Mode mode_) external {
        mode = mode_;
    }

    function attackWithdrawEth() external {
        VAULT.withdraw(address(0));
    }

    function submitWork(uint256 escrowId, uint256 milestoneId, bytes32 hash) external {
        VAULT.submitMilestone(escrowId, milestoneId, hash);
    }

    function accept(uint256 escrowId) external {
        VAULT.acceptEscrow(escrowId);
    }

    receive() external payable {
        if (mode == Mode.RejectEth) {
            revert("Eth rejected");
        }

        if (reentryAttempts == 0) {
            reentryAttempts++;
            if (mode == Mode.ReenterAndRevert) {
                VAULT.withdraw(address(0));
            } else {
                try VAULT.withdraw(address(0)) {
                    reentrySucceeded = true;
                } catch (bytes memory err) {
                    lastRevertData = err;
                }
            }
        }
    }
}
