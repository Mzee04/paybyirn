// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Script} from "forge-std/Script.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {InvoiceSettlement} from "../src/InvoiceSettlement.sol";
import {MockUSD8} from "../test/helpers/MockUSD8.sol";

contract Deploy is Script {
    address internal constant TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;

    function run() external returns (InvoiceSettlement settlement) {
        uint256 deployer = vm.envUint("TREASURY_OWNER_PRIVATE_KEY");
        address owner = vm.addr(deployer);
        require(owner != 0xf39Fd6e51aad88F6F4ce6aB8827279cffFb92266, "Use a fresh deployer");
        require(block.chainid == 44005 || block.chainid == 440050 || block.chainid == 31337, "Wrong chain");
        require(block.chainid == 31337 || address(TUSD8).code.length > 0, "Missing tUSD8");
        vm.startBroadcast(deployer);
        IERC20 token = block.chainid == 31337 ? IERC20(new MockUSD8()) : IERC20(TUSD8);
        settlement = new InvoiceSettlement(
            token,
            vm.envAddress("CLEARANCE_SIGNER_ADDRESS"),
            vm.envAddress("COLLECTION_ADDRESS"),
            vm.envAddress("TAX_AUTHORITY_ADDRESS")
        );
        vm.stopBroadcast();
    }
}
