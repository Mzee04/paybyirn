// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20, SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ECDSA} from "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import {EIP712} from "@openzeppelin/contracts/utils/cryptography/EIP712.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

contract InvoiceSettlement is EIP712, ReentrancyGuard {
    using SafeERC20 for IERC20;

    enum Status { None, Pending, Partial, Paid, Rejected }

    struct Terms {
        address seller;
        address buyer;
        uint128 net;
        uint128 vat;
        uint16 vatBps;
        uint64 issuedAt;
        uint64 dueAt;
    }

    struct Invoice {
        address seller;
        address buyer;
        uint128 net;
        uint128 vat;
        uint128 paid;
        uint128 paidVat;
        uint16 vatBps;
        uint64 issuedAt;
        uint64 dueAt;
        Status status;
    }

    struct PayOrder {
        bytes32 irnHash;
        address buyer;
        uint128 amount;
        bool applyVatCredit;
        uint64 deadline;
        bytes32 nonce;
    }

    struct Payment {
        uint128 paid;
        uint128 paidVat;
        uint128 vatPart;
        uint128 netPart;
        uint128 credit;
        Status status;
    }

    struct Key {
        uint64 expiry;
        uint128 perInvoiceCap;
        uint128 dailyCap;
        bool active;
    }

    bytes32 private constant CLEARANCE_TYPEHASH = keccak256(
        "Clearance(bytes32 irnHash,address seller,address buyer,uint128 net,uint128 vat,uint16 vatBps,uint64 issuedAt,uint64 dueAt)"
    );
    bytes32 private constant PAY_ORDER_TYPEHASH = keccak256(
        "PayOrder(bytes32 irnHash,address buyer,uint128 amount,bool applyVatCredit,uint64 deadline,bytes32 nonce)"
    );

    IERC20 public immutable token;
    address public immutable nrsCollection;
    address public immutable taxAuthority;
    address public clearanceSigner;

    mapping(uint16 => bool) public vatRateAllowed;
    mapping(bytes32 => Invoice) private invoices;
    mapping(address => uint256) private vatAccount;
    mapping(address => mapping(address => Key)) private keys;
    mapping(address => mapping(address => mapping(uint32 => uint128))) public spentOnDay;
    mapping(address => mapping(address => mapping(bytes32 => uint128))) public spentOnInvoice;
    mapping(address => mapping(bytes32 => bool)) public usedOrder;

    error AlreadyRegistered();
    error BadIrn();
    error BadClearance();
    error VatRateNotAllowed(uint16 bps);
    error VatMismatch(uint256 expected, uint256 actual);
    error ZeroAmount();
    error ZeroAddress();
    error InvalidTerms();
    error SellerIsBuyer();
    error UnknownInvoice();
    error NotPayable(Status status);
    error AmountTooHigh(uint128 remainingAmount);
    error WrongBuyer();
    error OrderExpired();
    error OrderReplayed();
    error KeyNotActive();
    error KeyExpired();
    error OverPerInvoiceCap(uint128 cap);
    error OverDailyCap(uint128 cap, uint128 spent);
    error BadOrderSignature();
    error NotBuyer();
    error InvalidKeyParams();
    error NothingToRemit();
    error NotTaxAuthority();

    event InvoiceRegistered(
        bytes32 indexed irnHash, string irn, address indexed seller, address indexed buyer,
        uint128 net, uint128 vat, uint16 vatBps, uint64 dueAt
    );
    event InvoicePaid(
        bytes32 indexed irnHash, address indexed buyer, address indexed signer, uint128 amount,
        uint128 netPart, uint128 vatPart, uint128 credit, uint128 paid, Status status
    );
    event InvoiceRejected(bytes32 indexed irnHash);
    event KeyGranted(address indexed buyer, address indexed key, uint128 perInvoiceCap, uint128 dailyCap, uint64 expiry);
    event KeyRevoked(address indexed buyer, address indexed key);
    event VatRemitted(address indexed taxpayer, uint256 amount, address indexed collection);
    event VatRateSet(uint16 indexed bps, bool allowed);
    event ClearanceSignerRotated(address indexed signer);

    constructor(IERC20 token_, address clearanceSigner_, address nrsCollection_, address taxAuthority_)
        EIP712("InvoiceSettlement", "1")
    {
        if (
            address(token_) == address(0) || clearanceSigner_ == address(0) ||
            nrsCollection_ == address(0) || taxAuthority_ == address(0)
        ) revert ZeroAddress();
        token = token_;
        clearanceSigner = clearanceSigner_;
        nrsCollection = nrsCollection_;
        taxAuthority = taxAuthority_;
        vatRateAllowed[0] = true;
        vatRateAllowed[750] = true;
    }

    modifier onlyTaxAuthority() {
        if (msg.sender != taxAuthority) revert NotTaxAuthority();
        _;
    }

    function setVatRate(uint16 bps, bool allowed) external onlyTaxAuthority {
        if (bps > 10_000) revert InvalidTerms();
        vatRateAllowed[bps] = allowed;
        emit VatRateSet(bps, allowed);
    }

    function rotateClearanceSigner(address signer) external onlyTaxAuthority {
        if (signer == address(0)) revert ZeroAddress();
        clearanceSigner = signer;
        emit ClearanceSignerRotated(signer);
    }

    function registerInvoice(string calldata irn, Terms calldata t, bytes calldata signature) external {
        if (!_validIrn(bytes(irn))) revert BadIrn();
        bytes32 irnHash = keccak256(bytes(irn));
        if (invoices[irnHash].status != Status.None) revert AlreadyRegistered();
        if (!vatRateAllowed[t.vatBps]) revert VatRateNotAllowed(t.vatBps);
        if (t.net == 0) revert ZeroAmount();
        if (t.seller == address(0) || t.buyer == address(0)) revert ZeroAddress();
        if (t.seller == t.buyer) revert SellerIsBuyer();
        if (uint256(t.net) + t.vat > type(uint128).max || t.dueAt < t.issuedAt) revert InvalidTerms();
        uint256 expected = (uint256(t.net) * t.vatBps + 5_000) / 10_000;
        if (t.vat != expected) revert VatMismatch(expected, t.vat);
        (address signer,,) = ECDSA.tryRecover(clearanceDigest(t, irnHash), signature);
        if (signer != clearanceSigner) revert BadClearance();

        invoices[irnHash] = Invoice(t.seller, t.buyer, t.net, t.vat, 0, 0, t.vatBps, t.issuedAt, t.dueAt, Status.Pending);
        emit InvoiceRegistered(irnHash, irn, t.seller, t.buyer, t.net, t.vat, t.vatBps, t.dueAt);
    }

    function payWithOrder(PayOrder calldata o, bytes calldata signature) external nonReentrant {
        if (block.timestamp > o.deadline) revert OrderExpired();
        if (usedOrder[o.buyer][o.nonce]) revert OrderReplayed();

        Invoice storage invoice = invoices[o.irnHash];
        if (invoice.status == Status.None) revert UnknownInvoice();
        if (invoice.status != Status.Pending && invoice.status != Status.Partial) revert NotPayable(invoice.status);
        if (invoice.buyer != o.buyer) revert WrongBuyer();
        if (o.amount == 0) revert ZeroAmount();
        uint128 total = invoice.net + invoice.vat;
        uint128 left = total - invoice.paid;
        if (o.amount > left) revert AmountTooHigh(left);

        address signer = _authorizeOrder(o, signature);
        Payment memory p;

        // Cumulative rounding prevents tiny instalments from deferring more VAT than the final
        // instalment can cover. Once fully paid, the cumulative amount equals the cleared VAT.
        p.paid = invoice.paid + o.amount;
        p.paidVat = uint128(uint256(p.paid) * invoice.vat / total);
        p.vatPart = p.paidVat - invoice.paidVat;
        p.netPart = o.amount - p.vatPart;
        if (o.applyVatCredit) {
            uint256 available = vatAccount[o.buyer];
            p.credit = available < p.vatPart ? uint128(available) : p.vatPart;
            vatAccount[o.buyer] = available - p.credit;
        }

        p.status = p.paid == total ? Status.Paid : Status.Partial;
        invoice.paid = p.paid;
        invoice.paidVat = p.paidVat;
        invoice.status = p.status;
        usedOrder[o.buyer][o.nonce] = true;
        vatAccount[invoice.seller] += p.vatPart;

        if (o.amount != p.credit) token.safeTransferFrom(o.buyer, address(this), o.amount - p.credit);
        if (p.netPart != 0) token.safeTransfer(invoice.seller, p.netPart);
        emit InvoicePaid(o.irnHash, o.buyer, signer, o.amount, p.netPart, p.vatPart, p.credit, p.paid, p.status);
    }

    function _authorizeOrder(PayOrder calldata o, bytes calldata signature) private returns (address signer) {
        ECDSA.RecoverError recoverError;
        (signer, recoverError,) = ECDSA.tryRecover(orderDigest(o), signature);
        if (recoverError != ECDSA.RecoverError.NoError) revert BadOrderSignature();
        if (signer != o.buyer) _chargeKey(o, signer);
    }

    function _chargeKey(PayOrder calldata o, address signer) private {
        Key storage key = keys[o.buyer][signer];
        if (!key.active) revert KeyNotActive();
        if (block.timestamp >= key.expiry) revert KeyExpired();
        uint256 invoiceSpend = uint256(spentOnInvoice[o.buyer][signer][o.irnHash]) + o.amount;
        if (invoiceSpend > key.perInvoiceCap) revert OverPerInvoiceCap(key.perInvoiceCap);
        uint32 day = uint32(block.timestamp / 1 days);
        uint128 spent = spentOnDay[o.buyer][signer][day];
        uint256 daySpend = uint256(spent) + o.amount;
        if (daySpend > key.dailyCap) revert OverDailyCap(key.dailyCap, spent);
        spentOnInvoice[o.buyer][signer][o.irnHash] = uint128(invoiceSpend);
        spentOnDay[o.buyer][signer][day] = uint128(daySpend);
    }

    function grantKey(address key, uint128 perInvoiceCap, uint128 dailyCap, uint64 expiry) external {
        if (
            key == address(0) || key == msg.sender || perInvoiceCap == 0 || perInvoiceCap > dailyCap ||
            expiry <= block.timestamp || expiry - block.timestamp > 30 days
        ) revert InvalidKeyParams();
        keys[msg.sender][key] = Key(expiry, perInvoiceCap, dailyCap, true);
        emit KeyGranted(msg.sender, key, perInvoiceCap, dailyCap, expiry);
    }

    function revokeKey(address key) external {
        keys[msg.sender][key].active = false;
        emit KeyRevoked(msg.sender, key);
    }

    function rejectInvoice(bytes32 irnHash) external {
        Invoice storage invoice = invoices[irnHash];
        if (invoice.status == Status.None) revert UnknownInvoice();
        if (invoice.buyer != msg.sender) revert NotBuyer();
        if (invoice.status != Status.Pending) revert NotPayable(invoice.status);
        invoice.status = Status.Rejected;
        emit InvoiceRejected(irnHash);
    }

    function remitVat(address taxpayer) external nonReentrant {
        uint256 amount = vatAccount[taxpayer];
        if (amount == 0) revert NothingToRemit();
        delete vatAccount[taxpayer];
        token.safeTransfer(nrsCollection, amount);
        emit VatRemitted(taxpayer, amount, nrsCollection);
    }

    function invoiceOf(bytes32 irnHash) external view returns (Invoice memory) {
        return invoices[irnHash];
    }

    function remaining(bytes32 irnHash) external view returns (uint128) {
        Invoice storage i = invoices[irnHash];
        return i.net + i.vat - i.paid;
    }

    function vatBalance(address taxpayer) external view returns (uint256) {
        return vatAccount[taxpayer];
    }

    function keyOf(address buyer, address key) external view returns (Key memory) {
        return keys[buyer][key];
    }

    function spentToday(address buyer, address key) external view returns (uint128) {
        return spentOnDay[buyer][key][uint32(block.timestamp / 1 days)];
    }

    function orderDigest(PayOrder calldata o) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(
            PAY_ORDER_TYPEHASH, o.irnHash, o.buyer, o.amount, o.applyVatCredit, o.deadline, o.nonce
        )));
    }

    function clearanceDigest(Terms calldata t, bytes32 irnHash) public view returns (bytes32) {
        return _hashTypedDataV4(keccak256(abi.encode(
            CLEARANCE_TYPEHASH, irnHash, t.seller, t.buyer, t.net, t.vat, t.vatBps, t.issuedAt, t.dueAt
        )));
    }

    function domainSeparator() external view returns (bytes32) {
        return _domainSeparatorV4();
    }

    function _validIrn(bytes calldata value) private pure returns (bool) {
        uint256 length = value.length;
        if (length < 19 || length > 80 || value[length - 18] != "-" || value[length - 9] != "-") return false;
        for (uint256 i; i < length; ++i) {
            if (i == length - 18 || i == length - 9) continue;
            bytes1 c = value[i];
            if (c >= "0" && c <= "9") continue;
            if (i >= length - 8 || !((c >= "A" && c <= "Z") || (c >= "a" && c <= "z"))) return false;
        }
        return true;
    }
}
