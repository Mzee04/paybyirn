// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {InvoiceSettlement as S} from "../src/InvoiceSettlement.sol";
import {SettlementFixture} from "./helpers/SettlementFixture.sol";

contract RegistrationTest is SettlementFixture {
    function testRegistersAndEmitsClearedTerms() public {
        S.Terms memory t = terms();
        bytes memory signature = clear(IRN, t);
        vm.expectEmit(true, true, true, true);
        emit S.InvoiceRegistered(ID, IRN, seller, buyer, 400_000, 30_000, 750, t.dueAt);
        settlement.registerInvoice(IRN, t, signature);
        assertEq(uint8(settlement.invoiceOf(ID).status), uint8(S.Status.Pending));
        assertEq(settlement.remaining(ID), 430_000);
    }

    function testBadClearance() public {
        S.Terms memory t = terms();
        bytes memory signature = signed(OTHER_KEY, settlement.clearanceDigest(t, ID));
        vm.expectRevert(S.BadClearance.selector);
        settlement.registerInvoice(IRN, t, signature);
    }

    function testChangedNetRejected() public {
        S.Terms memory t = terms();
        bytes memory signature = clear(IRN, t);
        t.net = 40_000; t.vat = 3_000;
        vm.expectRevert(S.BadClearance.selector);
        settlement.registerInvoice(IRN, t, signature);
    }

    function testChangedVatRejected() public {
        S.Terms memory t = terms();
        bytes memory signature = clear(IRN, t);
        t.vat++;
        vm.expectRevert(abi.encodeWithSelector(S.VatMismatch.selector, 30_000, 30_001));
        settlement.registerInvoice(IRN, t, signature);
    }

    function testChangedSellerRejected() public {
        S.Terms memory t = terms();
        bytes memory signature = clear(IRN, t);
        t.seller = mill;
        vm.expectRevert(S.BadClearance.selector);
        settlement.registerInvoice(IRN, t, signature);
    }

    function testChangedBuyerRejected() public {
        S.Terms memory t = terms();
        bytes memory signature = clear(IRN, t);
        t.buyer = mill;
        vm.expectRevert(S.BadClearance.selector);
        settlement.registerInvoice(IRN, t, signature);
    }

    function testChangedDueDateRejected() public {
        S.Terms memory t = terms();
        bytes memory signature = clear(IRN, t);
        t.dueAt++;
        vm.expectRevert(S.BadClearance.selector);
        settlement.registerInvoice(IRN, t, signature);
    }

    function testChangedIrnRejected() public {
        S.Terms memory t = terms();
        bytes memory signature = clear(IRN, t);
        vm.expectRevert(S.BadClearance.selector);
        settlement.registerInvoice("BIRN0002-PBIRN001-20261210", t, signature);
    }

    function testDuplicateIrnRejected() public {
        S.Terms memory t = terms();
        bytes memory signature = clear(IRN, t);
        settlement.registerInvoice(IRN, t, signature);
        vm.expectRevert(S.AlreadyRegistered.selector);
        settlement.registerInvoice(IRN, t, signature);
    }

    function testInvalidIrnRejected() public {
        S.Terms memory t = terms();
        vm.expectRevert(S.BadIrn.selector);
        settlement.registerInvoice("INV_1-PBIRN001-20261210", t, "");
    }

    function testDisallowedRateRejected() public {
        S.Terms memory t = terms();
        t.vatBps = 1000;
        t.vat = 40_000;
        vm.expectRevert(abi.encodeWithSelector(S.VatRateNotAllowed.selector, 1000));
        settlement.registerInvoice(IRN, t, "");
    }

    function testHalfUpRounding() public {
        S.Terms memory t = terms();
        t.net = 20; t.vat = 2;
        register(IRN, t);
        assertEq(settlement.remaining(ID), 22);
    }

    function testAllowsZeroRate() public {
        S.Terms memory t = terms();
        t.vat = 0; t.vatBps = 0;
        register(IRN, t);
        assertEq(settlement.remaining(ID), 400_000);
    }

    function testSameBuyerSellerRejected() public {
        S.Terms memory t = terms();
        t.seller = t.buyer;
        vm.expectRevert(S.SellerIsBuyer.selector);
        settlement.registerInvoice(IRN, t, "");
    }

    function testRateSetByAuthorityOnly() public {
        vm.prank(buyer);
        vm.expectRevert(S.NotTaxAuthority.selector);
        settlement.setVatRate(1000, true);
        settlement.setVatRate(1000, true);
        assertTrue(settlement.vatRateAllowed(1000));
    }

    function testSignerRotationRejectsOldClearance() public {
        S.Terms memory t = terms();
        bytes memory signature = clear(IRN, t);
        settlement.rotateClearanceSigner(vm.addr(OTHER_KEY));
        vm.expectRevert(S.BadClearance.selector);
        settlement.registerInvoice(IRN, t, signature);
    }
}

contract PaymentTest is SettlementFixture {
    function setUp() public override {
        super.setUp();
        register(IRN, terms());
    }

    function testFullPaymentSplit() public {
        pay(order(ID, buyer, 430_000, false), BUYER_KEY);
        assertEq(token.balanceOf(seller), 400_000);
        assertEq(token.balanceOf(address(settlement)), 30_000);
        assertEq(settlement.vatBalance(seller), 30_000);
        assertEq(uint8(settlement.invoiceOf(ID).status), uint8(S.Status.Paid));
    }

    function testInstalmentsAdvancePartialToPaid() public {
        pay(order(ID, buyer, 100_003, false), BUYER_KEY);
        assertEq(uint8(settlement.invoiceOf(ID).status), uint8(S.Status.Partial));
        pay(order(ID, buyer, 329_997, false), BUYER_KEY);
        assertEq(settlement.invoiceOf(ID).paidVat, 30_000);
        assertEq(settlement.remaining(ID), 0);
        assertEq(token.balanceOf(seller), 400_000);
    }

    function testFinalDustInstalmentDoesNotUnderflow() public {
        S.Terms memory t = terms();
        t.net = 100; t.vat = 8;
        bytes32 id = register("DUST-PBIRN001-20261210", t);
        for (uint256 i; i < 108; i++) pay(order(id, buyer, 1, false), BUYER_KEY);
        assertEq(settlement.invoiceOf(id).paidVat, 8);
        assertEq(token.balanceOf(seller), 100);
    }

    function testOverpayRejected() public {
        S.PayOrder memory o = order(ID, buyer, 430_001, false);
        vm.expectRevert(abi.encodeWithSelector(S.AmountTooHigh.selector, 430_000));
        settlement.payWithOrder(o, "");
    }

    function testZeroPaymentRejected() public {
        S.PayOrder memory o = order(ID, buyer, 0, false);
        vm.expectRevert(S.ZeroAmount.selector);
        settlement.payWithOrder(o, "");
    }

    function testWrongBuyerRejected() public {
        S.PayOrder memory o = order(ID, mill, 1, false);
        vm.expectRevert(S.WrongBuyer.selector);
        settlement.payWithOrder(o, "");
    }

    function testDeadlinePassed() public {
        S.PayOrder memory o = order(ID, buyer, 1, false);
        vm.warp(o.deadline + 1);
        vm.expectRevert(S.OrderExpired.selector);
        settlement.payWithOrder(o, "");
    }

    function testReplayRejected() public {
        S.PayOrder memory o = order(ID, buyer, 200_000, false);
        bytes memory signature = signed(BUYER_KEY, settlement.orderDigest(o));
        settlement.payWithOrder(o, signature);
        vm.expectRevert(S.OrderReplayed.selector);
        settlement.payWithOrder(o, signature);
    }

    function testMalformedSignatureRejected() public {
        S.PayOrder memory o = order(ID, buyer, 1, false);
        vm.expectRevert(S.BadOrderSignature.selector);
        settlement.payWithOrder(o, hex"1234");
    }

    function testPaidInvoiceCannotBePaidAgain() public {
        pay(order(ID, buyer, 430_000, false), BUYER_KEY);
        S.PayOrder memory o = order(ID, buyer, 1, false);
        vm.expectRevert(abi.encodeWithSelector(S.NotPayable.selector, S.Status.Paid));
        settlement.payWithOrder(o, "");
    }

    function testCannotPayRejectedInvoice() public {
        vm.prank(buyer);
        settlement.rejectInvoice(ID);
        S.PayOrder memory o = order(ID, buyer, 1, false);
        vm.expectRevert(abi.encodeWithSelector(S.NotPayable.selector, S.Status.Rejected));
        settlement.payWithOrder(o, "");
    }

    function testStrangerCannotReject() public {
        vm.expectRevert(S.NotBuyer.selector);
        settlement.rejectInvoice(ID);
    }

    function testCannotRejectPartial() public {
        pay(order(ID, buyer, 10, false), BUYER_KEY);
        vm.prank(buyer);
        vm.expectRevert(abi.encodeWithSelector(S.NotPayable.selector, S.Status.Partial));
        settlement.rejectInvoice(ID);
    }

    function testUnknownInvoiceRejected() public {
        S.PayOrder memory o = order(bytes32("missing"), buyer, 1, false);
        vm.expectRevert(S.UnknownInvoice.selector);
        settlement.payWithOrder(o, "");
    }

    function testRevertingTokenTransferRollsBack() public {
        standardGrant();
        vm.prank(buyer);
        token.approve(address(settlement), 0);
        S.PayOrder memory o = order(ID, buyer, 430_000, false);
        bytes memory signature = signed(AP_KEY, settlement.orderDigest(o));
        vm.expectRevert();
        settlement.payWithOrder(o, signature);
        assertEq(settlement.spentToday(buyer, ap), 0);
        assertFalse(settlement.usedOrder(buyer, o.nonce));
        assertEq(settlement.remaining(ID), 430_000);
    }
}

contract KeyAndVatTest is SettlementFixture {
    function testPerInvoiceCap() public {
        register(IRN, terms());
        grant(400_000, 500_000, uint64(block.timestamp + 1 days));
        S.PayOrder memory o = order(ID, buyer, 430_000, false);
        bytes memory signature = signed(AP_KEY, settlement.orderDigest(o));
        vm.expectRevert(abi.encodeWithSelector(S.OverPerInvoiceCap.selector, 400_000));
        settlement.payWithOrder(o, signature);
    }

    function testPerInvoiceCapCountsEarlierInstalments() public {
        register(IRN, terms());
        grant(400_000, 500_000, uint64(block.timestamp + 1 days));
        pay(order(ID, buyer, 200_000, false), AP_KEY);
        S.PayOrder memory o = order(ID, buyer, 230_000, false);
        bytes memory signature = signed(AP_KEY, settlement.orderDigest(o));
        vm.expectRevert(abi.encodeWithSelector(S.OverPerInvoiceCap.selector, 400_000));
        settlement.payWithOrder(o, signature);
    }

    function testDailyCapAcrossInvoices() public {
        register(IRN, terms());
        bytes32 other = register("SECOND-PBIRN001-20261210", terms());
        grant(450_000, 800_000, uint64(block.timestamp + 1 days));
        pay(order(ID, buyer, 430_000, false), AP_KEY);
        S.PayOrder memory o = order(other, buyer, 430_000, false);
        bytes memory signature = signed(AP_KEY, settlement.orderDigest(o));
        vm.expectRevert(abi.encodeWithSelector(S.OverDailyCap.selector, 800_000, 430_000));
        settlement.payWithOrder(o, signature);
    }

    function testUtcRollover() public {
        register(IRN, terms());
        grant(500_000, 500_000, uint64(block.timestamp + 2 days));
        pay(order(ID, buyer, 430_000, false), AP_KEY);
        vm.warp((block.timestamp / 1 days + 1) * 1 days);
        assertEq(settlement.spentToday(buyer, ap), 0);
        bytes32 other = register("NEXT-PBIRN001-20261210", terms());
        pay(order(other, buyer, 430_000, false), AP_KEY);
        assertEq(settlement.spentToday(buyer, ap), 430_000);
    }

    function testExpiryIsExclusive() public {
        register(IRN, terms());
        uint64 expiry = uint64(block.timestamp + 30);
        grant(500_000, 500_000, expiry);
        vm.warp(expiry);
        S.PayOrder memory o = order(ID, buyer, 430_000, false);
        bytes memory signature = signed(AP_KEY, settlement.orderDigest(o));
        vm.expectRevert(S.KeyExpired.selector);
        settlement.payWithOrder(o, signature);
    }

    function testRevokedImmediately() public {
        register(IRN, terms());
        standardGrant();
        vm.prank(buyer);
        settlement.revokeKey(ap);
        S.PayOrder memory o = order(ID, buyer, 430_000, false);
        bytes memory signature = signed(AP_KEY, settlement.orderDigest(o));
        vm.expectRevert(S.KeyNotActive.selector);
        settlement.payWithOrder(o, signature);
    }

    function testRegrantPreservesSpending() public {
        register(IRN, terms());
        standardGrant();
        pay(order(ID, buyer, 100_000, false), AP_KEY);
        vm.prank(buyer);
        settlement.revokeKey(ap);
        standardGrant();
        pay(order(ID, buyer, 330_000, false), AP_KEY);
        assertEq(settlement.spentToday(buyer, ap), 430_000);
    }

    function testGrantThirtyDayMaximum() public {
        vm.prank(buyer);
        vm.expectRevert(S.InvalidKeyParams.selector);
        settlement.grantKey(ap, 1, 1, uint64(block.timestamp + 30 days + 1));
    }

    function testGrantCapOrder() public {
        vm.prank(buyer);
        vm.expectRevert(S.InvalidKeyParams.selector);
        settlement.grantKey(ap, 2, 1, uint64(block.timestamp + 5));
    }

    function testKeyNotAuthorizedForAnotherBuyer() public {
        standardGrant();
        S.Terms memory t = terms();
        t.buyer = mill;
        register(IRN, t);
        S.PayOrder memory o = order(ID, mill, 430_000, false);
        bytes memory signature = signed(AP_KEY, settlement.orderDigest(o));
        vm.expectRevert(S.KeyNotActive.selector);
        settlement.payWithOrder(o, signature);
    }

    function testOwnerSignatureNeedsNoGrant() public {
        register(IRN, terms());
        pay(order(ID, buyer, 430_000, false), BUYER_KEY);
        assertEq(settlement.spentToday(buyer, ap), 0);
    }

    function testOnlyBuyerCanRevokeItsGrant() public {
        standardGrant();
        settlement.revokeKey(ap);
        assertTrue(settlement.keyOf(buyer, ap).active);
    }

    function testAnyoneCanRemitOnlyToCollection() public {
        register(IRN, terms());
        pay(order(ID, buyer, 430_000, false), BUYER_KEY);
        vm.prank(mill);
        settlement.remitVat(seller);
        assertEq(settlement.vatBalance(seller), 0);
        assertEq(token.balanceOf(collector), 30_000);
        assertEq(token.balanceOf(mill), 0);
    }

    function testNothingToRemit() public {
        vm.expectRevert(S.NothingToRemit.selector);
        settlement.remitVat(seller);
    }

    function testCreditCappedAtInputVatAndTracksSupplyChain() public {
        register(IRN, terms());
        pay(order(ID, buyer, 430_000, false), BUYER_KEY);
        vm.prank(seller);
        token.approve(address(settlement), 400_000);
        S.Terms memory purchase = terms();
        purchase.seller = mill; purchase.buyer = seller; purchase.net = 200_000; purchase.vat = 15_000;
        bytes32 millId = register("MILL-PBIRN001-20261210", purchase);
        pay(order(millId, seller, 215_000, true), SELLER_KEY);
        assertEq(token.balanceOf(seller), 200_000);
        assertEq(token.balanceOf(mill), 200_000);
        assertEq(settlement.vatBalance(seller), 15_000);
        assertEq(settlement.vatBalance(mill), 15_000);
        settlement.remitVat(seller);
        settlement.remitVat(mill);
        assertEq(token.balanceOf(collector), 30_000);
        assertEq(token.balanceOf(address(settlement)), 0);
    }
}
