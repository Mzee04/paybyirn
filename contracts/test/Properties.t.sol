// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {StdInvariant} from "forge-std/StdInvariant.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {InvoiceSettlement as S} from "../src/InvoiceSettlement.sol";
import {SettlementFixture} from "./helpers/SettlementFixture.sol";

contract SplitProperties is SettlementFixture {
    function testFuzzSingleSplitConserves(uint128 net, uint128 first) public {
        net = uint128(bound(net, 1, 1_000_000_000));
        S.Terms memory t = terms();
        t.net = net; t.vat = uint128((uint256(net) * 750 + 5000) / 10_000);
        register(IRN, t);
        first = uint128(bound(first, 1, uint256(net) + t.vat));
        pay(order(ID, buyer, first, false), BUYER_KEY);
        assertEq(token.balanceOf(seller) + settlement.vatBalance(seller), first);
    }

    function testFuzzTotalSplitAfterManyInstalments(uint64 net, uint256 seed) public {
        S.Terms memory t = terms();
        t.net = uint128(bound(net, 1, 1_000_000_000));
        t.vat = uint128((uint256(t.net) * 750 + 5000) / 10_000);
        register(IRN, t);
        for (uint256 i; i < 10; i++) {
            uint128 left = settlement.remaining(ID);
            if (left == 0) break;
            uint128 amount = i == 9 ? left : uint128(bound(uint256(keccak256(abi.encode(seed, i))), 1, left));
            pay(order(ID, buyer, amount, false), BUYER_KEY);
        }
        assertEq(token.balanceOf(seller), t.net);
        assertEq(settlement.vatBalance(seller), t.vat);
    }

    function testFuzzDailyCapNeverExceeded(uint128 cap, uint128 ask) public {
        cap = uint128(bound(cap, 1, 430_000));
        ask = uint128(bound(ask, 1, 430_000));
        register(IRN, terms());
        grant(430_000, 500_000, uint64(block.timestamp + 1 days));
        bytes32 other = register("SECOND-PBIRN001-20261210", terms());
        pay(order(ID, buyer, cap, false), AP_KEY);
        S.PayOrder memory o = order(other, buyer, ask, false);
        bytes memory signature = signed(AP_KEY, settlement.orderDigest(o));
        if (uint256(cap) + ask > 500_000) vm.expectRevert(abi.encodeWithSelector(S.OverDailyCap.selector, 500_000, cap));
        settlement.payWithOrder(o, signature);
        assertLe(settlement.spentToday(buyer, ap), 500_000);
    }

    function testFuzzBookedVatNeverExceedsCleared(uint128 amount) public {
        register(IRN, terms());
        uint128 first = uint128(bound(amount, 1, 430_000));
        pay(order(ID, buyer, first, false), BUYER_KEY);
        assertLe(settlement.invoiceOf(ID).paidVat, settlement.invoiceOf(ID).vat);
    }
}

contract SettlementHandler is Test {
    S public settlement;
    address private buyer;
    address private ap;
    address private seller;
    uint256 private signerKey;
    bytes32 private first;
    bytes32 private second;
    uint256 private nonce;
    bool public paidWhileRevoked;
    uint256 public remitted;

    constructor(S target, address buyer_, address seller_, uint256 apKey, bytes32 first_, bytes32 second_) {
        settlement = target;
        buyer = buyer_;
        seller = seller_;
        signerKey = apKey;
        ap = vm.addr(apKey);
        first = first_;
        second = second_;
    }

    function toggle(bool active) external {
        vm.prank(buyer);
        if (active) settlement.grantKey(ap, 430_000, 700_000, uint64(block.timestamp + 1 days));
        else settlement.revokeKey(ap);
    }

    function settle(bool chooseFirst, uint128 requested) external {
        bytes32 id = chooseFirst ? first : second;
        uint128 left = settlement.remaining(id);
        uint128 available = 700_000 - settlement.spentToday(buyer, ap);
        if (left == 0 || available == 0) return;
        uint128 amount = uint128(bound(requested, 1, left < available ? left : available));
        S.PayOrder memory o = S.PayOrder(id, buyer, amount, false, uint64(block.timestamp + 60), bytes32(++nonce));
        (uint8 v, bytes32 r, bytes32 s) = vm.sign(signerKey, settlement.orderDigest(o));
        bool active = settlement.keyOf(buyer, ap).active;
        try settlement.payWithOrder(o, abi.encodePacked(r, s, v)) {
            if (!active) paidWhileRevoked = true;
        } catch {
            assertFalse(active, "active and within scope");
        }
    }

    function remit() external {
        uint256 current = settlement.vatBalance(seller);
        if (current == 0) return;
        settlement.remitVat(seller);
        remitted += current;
    }
}

contract SettlementInvariant is SettlementFixture {
    bytes32 private second;
    SettlementHandler private handler;

    function setUp() public override {
        super.setUp();
        register(IRN, terms());
        second = register("SECOND-PBIRN001-20261210", terms());
        handler = new SettlementHandler(settlement, buyer, seller, AP_KEY, ID, second);
        targetContract(address(handler));
        bytes4[] memory selectors = new bytes4[](3);
        selectors[0] = handler.toggle.selector;
        selectors[1] = handler.settle.selector;
        selectors[2] = handler.remit.selector;
        targetSelector(FuzzSelector(address(handler), selectors));
    }

    function invariantVaultBalanceMatchesAccount() public view {
        assertEq(token.balanceOf(address(settlement)), settlement.vatBalance(seller));
    }

    function invariantPaidAndPaidVatBounded() public view {
        S.Invoice memory a = settlement.invoiceOf(ID);
        S.Invoice memory b = settlement.invoiceOf(second);
        assertLe(a.paid, a.net + a.vat);
        assertLe(b.paid, b.net + b.vat);
        assertLe(a.paidVat, a.vat);
        assertLe(b.paidVat, b.vat);
    }

    function invariantFinalVatAndSellerNetExact() public view {
        S.Invoice memory a = settlement.invoiceOf(ID);
        S.Invoice memory b = settlement.invoiceOf(second);
        if (a.status == S.Status.Paid) assertEq(a.paidVat, a.vat);
        if (b.status == S.Status.Paid) assertEq(b.paidVat, b.vat);
        assertEq(token.balanceOf(seller), uint256(a.paid - a.paidVat) + (b.paid - b.paidVat));
    }

    function invariantDailyCap() public view {
        assertLe(settlement.spentToday(buyer, ap), 700_000);
    }

    function invariantRevokedKeyNeverPaid() public view {
        assertFalse(handler.paidWhileRevoked());
    }

    function invariantDestinationsFixed() public view {
        assertEq(token.balanceOf(collector), handler.remitted());
        assertEq(token.balanceOf(address(handler)), 0);
        assertEq(token.balanceOf(ap), 0);
        assertEq(token.balanceOf(buyer) + token.balanceOf(seller) + token.balanceOf(collector) +
            token.balanceOf(address(settlement)), 100 ether);
    }
}
