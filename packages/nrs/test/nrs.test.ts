import { generateKeyPairSync } from "node:crypto";
import { describe, it, expect } from "vitest";
import { applyUpdate, buildIrn, makeInvoice, parseUpdate, quote, validDate, validIrn, validateInvoice, vatFor } from "../src/index";
import { qrCodec } from "../src/qr";

const issue = "2026-12-10";
const due = "2026-12-17";
const sample = () => makeInvoice("BIRN0001", issue, due);
const irn = "BIRN0001-PBIRN001-20261210";
const reference = "0x" + "1".repeat(64);

describe("IRN", () => {
  it("builds the documented layout", () => expect(buildIrn("BIRN0001", "PBIRN001", issue)).toBe(irn));
  it("accepts the 80-character boundary", () => expect(validIrn("A".repeat(62) + "-PBIRN001-20261210")).toBe(true));
  it.each([
    "BIRN_0001-PBIRN001-20261210", "-PBIRN001-20261210", "BIRN0001-PBIR001-20261210",
    "BIRN0001-PBIRN001-2026A210", "A".repeat(63) + "-PBIRN001-20261210", "abc",
  ])("rejects malformed IRN %s", value => expect(validIrn(value)).toBe(false));
  it("rejects a rolled-over calendar date", () => expect(validDate("2026-02-29")).toBe(false));
  it("checks the IRN date against the invoice", () => {
    const data = sample(); data.issue_date = "2026-12-11";
    expect(() => validateInvoice(data)).toThrow("date");
  });
});

describe("MOCK invoice validation", () => {
  it("validates the sample totals", () => expect(validateInvoice(sample())).toMatchObject({ irn, net: 400_000n, vat: 30_000n }));
  it("rejects a non-UUID business ID", () => {
    expect(() => validateInvoice({ ...sample(), business_id: "fake" })).toThrow("UUID");
  });
  it("rejects a missing mandatory party", () => {
    expect(() => validateInvoice({ ...sample(), accounting_supplier_party: undefined })).toThrow("supplier");
  });
  it("rejects a missing TIN", () => {
    const data = sample(); data.accounting_supplier_party.tin = "";
    expect(() => validateInvoice(data)).toThrow("TIN");
  });
  it("rejects unstable invoice currency", () => {
    expect(() => validateInvoice({ ...sample(), document_currency_code: "USD" })).toThrow("NGN");
  });
  it("rejects the wrong rate", () => {
    const data = sample(); data.tax_total[0].tax_subtotal[0].tax_category.percent = 10;
    expect(() => validateInvoice(data)).toThrow("STANDARD_VAT");
  });
  it("rejects inconsistent VAT amounts", () => {
    const data = sample(); data.tax_total[0].tax_subtotal[0].tax_amount++;
    expect(() => validateInvoice(data)).toThrow("VAT amount");
  });
  it("rejects added payable value", () => {
    const data = sample(); data.legal_monetary_total.payable_amount++;
    expect(() => validateInvoice(data)).toThrow("payable");
  });
  it("rejects a mismatched line value", () => {
    const data = sample(); data.invoice_line[0].price.price_amount++;
    expect(() => validateInvoice(data)).toThrow("net total");
  });
  it("rejects sub-kobo precision", () => {
    const data = sample(); data.invoice_line[0].line_extension_amount = 600.001;
    expect(() => validateInvoice(data)).toThrow("two decimal places");
  });
  it("uses the fixed MOCK FX and six token decimals", () => expect(quote(60_000n)).toEqual({ net: 400_000n, vat: 30_000n }));
  it("rounds VAT half up like Solidity", () => expect([vatFor(19n), vatFor(20n), vatFor(21n)]).toEqual([1n, 2n, 2n]));
  it("validates the over-cap preset", () => {
    const { net, vat } = validateInvoice(makeInvoice("LARGE", issue, due, "over-cap"));
    expect(net + vat).toBeGreaterThan(1_000_000n);
    expect(net + vat).toBeLessThan(1_500_010n);
  });
});

describe("MOCK payment status", () => {
  it("allows repeated PARTIAL updates followed by PAID", () => {
    const part = parseUpdate({ payment_status: "PARTIAL", reference, amount: 322.5 });
    const paid = parseUpdate({ payment_status: "PAID", reference });
    expect(applyUpdate(applyUpdate(applyUpdate("PENDING", part), part), paid)).toBe("PAID");
  });
  it.each([undefined, 0, "1.5", -1])("rejects invalid PARTIAL amount %s", amount => {
    expect(() => parseUpdate({ payment_status: "PARTIAL", reference, amount })).toThrow("positive");
  });
  it("requires no amount on PAID", () => expect(() => parseUpdate({ payment_status: "PAID", reference, amount: 645 })).toThrow("only for PARTIAL"));
  it("requires a mined reference format", () => expect(() => parseUpdate({ payment_status: "PAID", reference: "bank" })).toThrow("transaction hash"));
  it("does not regress PAID to PARTIAL", () => {
    expect(() => applyUpdate("PAID", parseUpdate({ payment_status: "PARTIAL", reference, amount: 1 }))).toThrow("cannot move");
  });
  it("accepts rejection of an unpaid invoice", () => {
    expect(applyUpdate("PENDING", parseUpdate({ payment_status: "REJECTED", reference }))).toBe("REJECTED");
  });
  it("rejects a rejection after money has moved", () => {
    expect(() => applyUpdate("PARTIAL", parseUpdate({ payment_status: "REJECTED", reference }))).toThrow("cannot move");
  });
});

describe("MOCK encrypted QR", () => {
  const key = generateKeyPairSync("rsa", { modulusLength: 2048 }).privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const qr = qrCodec(key);
  it("round-trips the IRN and epoch", () => {
    const { encrypted, proof } = qr.encrypt(irn, 1796851200);
    expect(encrypted).not.toContain(irn);
    expect(qr.verify(encrypted, proof)).toMatchObject({ irn, timestamp: 1796851200 });
  });
  it("rejects unauthenticated ciphertext before decoding", () => {
    const { encrypted, proof } = qr.encrypt(irn, 1796851200);
    const changed = (encrypted[0] === "A" ? "B" : "A") + encrypted.slice(1);
    expect(() => qr.verify(changed, proof)).toThrow("invalid");
  });
  it("rejects a short or invalid proof", () => {
    expect(() => qr.verify(qr.encrypt(irn, 1796851200).encrypted, "bad")).toThrow("invalid");
  });
  it("accepts the PEM format used by hosting environment variables", () => {
    const { encrypted, proof } = qr.encrypt(irn, 1796851200);
    expect(qrCodec(key.replaceAll("\n", "\\n")).verify(encrypted, proof).irn).toBe(irn);
  });
});
