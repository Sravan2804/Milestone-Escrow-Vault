// SPDX-License-Identifier: MIT
pragma solidity 0.8.39;

import {Script} from "forge-std/Script.sol";
import {console2} from "forge-std/console2.sol";
import {MilestoneEscrowVault} from "../src/MilestoneEscrowVault.sol";

/// @notice Deployment script for MilestoneEscrowVault on Base Sepolia (and compatible EVM chains with Cancun).
/// @dev Usage:
///      forge script script/Deploy.s.sol:Deploy --rpc-url base_sepolia --account deployer --broadcast \
///        --verify --verifier blockscout --verifier-url https://base-sepolia.blockscout.com/api/
contract Deploy is Script {
    function run() external returns (MilestoneEscrowVault vault) {
        vm.startBroadcast();
        vault = new MilestoneEscrowVault();
        vm.stopBroadcast();

        console2.log("MilestoneEscrowVault deployed at:", address(vault));
    }
}
