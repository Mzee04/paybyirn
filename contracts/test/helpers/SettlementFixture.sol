// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {InvoiceSettlement as Settlement} from "../../src/InvoiceSettlement.sol";
import {MockUSD8} from "./MockUSD8.sol";

abstract contract SettlementFixture is Test {
    string internal constant IRN = "BIRN0001-PBIRN001-20261210";
    bytes32 internal constant ID = keccak256(bytes(IRN));
    uint256 internal constant CLEARANCE_KEY = 0x101;
    uint256 internal constant BUYER_KEY = 0x102;
    uint256 internal constant AP_KEY = 0x103;
    uint256 internal constant SELLER_KEY = 0x104;
    uint256 internal constant OTHER_KEY = 0x105;
    address internal seller;
    address internal buyer;
    address internal ap;
    address internal collector;
    address internal mill;
    Settlement internal settlement;
    IERC20 internal token;
    uint256 private nonce;

    function setUp() public virtual {
        vm.warp(1_800_000_000);
        buyer = vm.addr(BUYER_KEY);
        seller = vm.addr(SELLER_KEY);
        ap = vm.addr(AP_KEY);
        mill = makeAddr("mill");
        collector = makeAddr("MOCK collection");
        MockUSD8 mock = new MockUSD8();
        token = mock;
        settlement = new Settlement(token, vm.addr(CLEARANCE_KEY), collector, address(this));
        mock.mint(buyer, 100 ether);
        vm.prank(buyer);
        token.approve(address(settlement), type(uint256).max);
    }

    function terms() internal view returns (Settlement.Terms memory) {
        return Settlement.Terms(seller, buyer, 400_000, 30_000, 750, uint64(block.timestamp), uint64(block.timestamp + 1 days));
    }

    function signed(uint256 key, bytes32 digest) internal pure returns (bytes memory) {
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(key, digest);
        return abi.encodePacked(r, s, v);
    }

    function clear(string memory irn, Settlement.Terms memory t) internal view returns (bytes memory) {
        return signed(CLEARANCE_KEY, settlement.clearanceDigest(t, keccak256(bytes(irn))));
    }

    function register(string memory irn, Settlement.Terms memory t) internal returns (bytes32 id) {
        bytes memory clearance = clear(irn, t);
        settlement.registerInvoice(irn, t, clearance);
        return keccak256(bytes(irn));
    }

    function order(bytes32 id, address who, uint128 amount, bool credit) internal returns (Settlement.PayOrder memory) {
        return Settlement.PayOrder(id, who, amount, credit, uint64(block.timestamp + 5 minutes), bytes32(++nonce));
    }

    function pay(Settlement.PayOrder memory o, uint256 key) internal {
        bytes memory signature = signed(key, settlement.orderDigest(o));
        settlement.payWithOrder(o, signature);
    }

    function grant(uint128 cap, uint128 daily, uint64 expiry) internal {
        vm.prank(buyer);
        settlement.grantKey(ap, cap, daily, expiry);
    }

    function standardGrant() internal {
        grant(1_000_000, 1_000_000, uint64(block.timestamp + 1 days));
    }
}
