// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {InvoiceSettlement as S} from "../../src/InvoiceSettlement.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SettlementFixture} from "../helpers/SettlementFixture.sol";

interface ITestUSD8 is IERC20 {
    function configureMinter(address minter, uint256 allowance) external returns (bool);
    function mint(address receiver, uint256 amount) external returns (bool);
    function decimals() external view returns (uint8);
}

contract AevumForkTest is SettlementFixture {
    address private constant TUSD8 = 0x456569838f1d43009A91ebA4263147Afd7233483;
    address private constant MASTER_MINTER = 0x4d4b7031D35B74215bebe33F6AF6e682Ea99d0b1;
    address private constant ENTRY_POINT = 0x0000000071727De22E5E9d8BAf0edAc6f37da032;
    address private constant KERNEL_FACTORY = 0xaac5D4240AF87249B3f71BC8E4A2cae074A3E419;

    function setUp() public override {
        require(block.chainid == 44005, "Run against an Aevum testnet fork");
        buyer = vm.addr(BUYER_KEY);
        seller = vm.addr(SELLER_KEY);
        ap = vm.addr(AP_KEY);
        collector = makeAddr("MOCK collection");
        token = IERC20(TUSD8);
        settlement = new S(token, vm.addr(CLEARANCE_KEY), collector, address(this));
        vm.prank(MASTER_MINTER);
        require(ITestUSD8(TUSD8).configureMinter(address(this), 10_000_000));
        require(ITestUSD8(TUSD8).mint(buyer, 10_000_000));
        vm.prank(buyer);
        token.approve(address(settlement), 10_000_000);
    }

    function testAevumAddressesHaveCode() public view {
        assertEq(ITestUSD8(TUSD8).decimals(), 6);
        assertGt(ENTRY_POINT.code.length, 0);
        assertGt(KERNEL_FACTORY.code.length, 0);
    }

    function testAevumTransferFrom() public {
        register(IRN, terms());
        pay(order(ID, buyer, 430_000, false), BUYER_KEY);
        assertEq(token.balanceOf(seller), 400_000);
        assertEq(token.balanceOf(address(settlement)), 30_000);
    }

    function testAevumPartialThenPaid() public {
        register(IRN, terms());
        standardGrant();
        pay(order(ID, buyer, 215_000, false), AP_KEY);
        assertEq(uint8(settlement.invoiceOf(ID).status), uint8(S.Status.Partial));
        pay(order(ID, buyer, 215_000, false), AP_KEY);
        assertEq(settlement.invoiceOf(ID).paidVat, 30_000);
    }

    function testAevumRemittance() public {
        register(IRN, terms());
        pay(order(ID, buyer, 430_000, false), BUYER_KEY);
        settlement.remitVat(seller);
        assertEq(token.balanceOf(collector), 30_000);
        assertEq(token.balanceOf(address(settlement)), 0);
    }

    function testAevumAllowanceFailureRollsBack() public {
        register(IRN, terms());
        vm.prank(buyer);
        token.approve(address(settlement), 0);
        S.PayOrder memory o = order(ID, buyer, 430_000, false);
        bytes memory sig = signed(BUYER_KEY, settlement.orderDigest(o));
        vm.expectRevert();
        settlement.payWithOrder(o, sig);
        assertEq(settlement.remaining(ID), 430_000);
    }

    function testAevumRevokedKeyCannotTransfer() public {
        register(IRN, terms());
        standardGrant();
        vm.prank(buyer);
        settlement.revokeKey(ap);
        S.PayOrder memory o = order(ID, buyer, 430_000, false);
        bytes memory sig = signed(AP_KEY, settlement.orderDigest(o));
        vm.expectRevert(S.KeyNotActive.selector);
        settlement.payWithOrder(o, sig);
        assertEq(token.balanceOf(seller), 0);
    }
}
