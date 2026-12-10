export const mockLabel = "MOCK • Hackathon stand-in for NRS MBS";
export const SERVICE_ID = "PBIRN001";
export const BUSINESS_ID = "b1090000-6f05-411e-9000-000000000001";
export const STANDARD_VAT_BPS = 750n;
export const MOCK_FX_NGN = 1500n;
export const PAYMENT_STATUSES = ["NONE", "PENDING", "PARTIAL", "PAID", "REJECTED"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export function validIrn(value: unknown): value is string {
  return typeof value === "string" && value.length <= 80 && /^[A-Za-z0-9]+-[A-Za-z0-9]{8}-[0-9]{8}$/.test(value);
}

export function buildIrn(reference: string, serviceId: string, issueDate: string) {
  const irn = [reference, serviceId, issueDate.replaceAll("-", "")].join("-");
  if (!validIrn(irn) || !validDate(issueDate)) throw new Error("Use a valid invoice reference, service ID and issue date.");
  return irn;
}

export function validDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value);
  return Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value;
}

export function vatFor(net: bigint, bps = STANDARD_VAT_BPS) {
  return (net * bps + 5000n) / 10_000n;
}

export function quote(netKobo: bigint) {
  const divisor = MOCK_FX_NGN * 100n;
  const net = (netKobo * 1_000_000n + divisor / 2n) / divisor;
  return { net, vat: vatFor(net) };
}

function ngn(kobo: bigint) {
  return Number(kobo) / 100;
}

function kobo(value: unknown, field: string): bigint {
  if (typeof value !== "number" || value < 0 || value > 1_000_000_000 || !/^\d+(\.\d{1,2})?$/.test(String(value))) {
    throw new Error(`Use a non-negative NGN amount with at most two decimal places for ${field}.`);
  }
  return BigInt(Math.round(value * 100));
}

export function object(value: unknown, field = "body"): Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value)) throw new Error(`Supply a JSON object for ${field}.`);
  return value as Record<string, unknown>;
}

function single(value: unknown, field: string): Record<string, unknown> {
  if (!Array.isArray(value) || value.length !== 1) throw new Error(`The MOCK invoice supports one ${field}.`);
  return object(value[0], field);
}

export const presets = { small: 60_000n, "over-cap": 209_302n };
export type Preset = keyof typeof presets;

export function makeInvoice(reference: string, issueDate: string, dueDate: string, preset: Preset = "small") {
  const net = presets[preset];
  const vat = vatFor(net);
  const quoted = quote(net);
  return {
    _mock: mockLabel,
    business_id: BUSINESS_ID,
    irn: buildIrn(reference, SERVICE_ID, issueDate),
    issue_date: issueDate,
    due_date: dueDate,
    invoice_type_code: "381",
    invoice_kind: "B2B",
    document_currency_code: "NGN",
    tax_currency_code: "NGN",
    payment_terms_note: `MOCK FX 1 tUSD8 = ₦1,500 · testnet quote ${((Number(quoted.net + quoted.vat)) / 1e6).toFixed(6)} tUSD8.`,
    accounting_supplier_party: {
      party_name: "Bisi Print & Pack Ltd (fictional)",
      tin: "TIN-0099990001",
      postal_address: { city_name: "Ikeja", country: "NG" },
    },
    accounting_customer_party: {
      party_name: "Lekki Fresh Juice Co. (fictional)",
      tin: "TIN-0099990002",
      postal_address: { city_name: "Lekki", country: "NG" },
    },
    tax_total: [{
      tax_amount: ngn(vat),
      tax_subtotal: [{
        taxable_amount: ngn(net),
        tax_amount: ngn(vat),
        tax_category: { id: "STANDARD_VAT", percent: 7.5 },
      }],
    }],
    legal_monetary_total: {
      line_extension_amount: ngn(net),
      tax_exclusive_amount: ngn(net),
      tax_inclusive_amount: ngn(net + vat),
      payable_amount: ngn(net + vat),
    },
    invoice_line: [{
      invoiced_quantity: 1,
      line_extension_amount: ngn(net),
      item: { name: "Branded printed juice pouches" },
      price: { price_amount: ngn(net), base_quantity: 1 },
    }],
  };
}

export function validateInvoice(value: unknown) {
  const data = object(value);
  const { irn, issue_date: issue, due_date: due } = data;
  if (!validIrn(irn)) throw new Error("The IRN format is invalid.");
  if (!validDate(issue) || !validDate(due) || due < issue || !irn.endsWith(issue.replaceAll("-", ""))) {
    throw new Error("Check the issue date, due date and date on the IRN.");
  }
  if (typeof data.business_id !== "string" || !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(data.business_id)) {
    throw new Error("business_id must be a UUID.");
  }
  if (data.invoice_type_code !== "381" || data.invoice_kind !== "B2B") throw new Error("MOCK clearance supports commercial B2B invoices.");
  if (data.document_currency_code !== "NGN" || data.tax_currency_code !== "NGN") throw new Error("MOCK invoices are in NGN.");
  const seller = object(data.accounting_supplier_party, "accounting_supplier_party");
  if (typeof seller.party_name !== "string" || !seller.party_name.trim() || typeof seller.tin !== "string" || !seller.tin.trim()) {
    throw new Error("Supply the seller name and TIN.");
  }

  const total = object(data.legal_monetary_total, "legal_monetary_total");
  const line = single(data.invoice_line, "invoice line");
  const item = object(line.item, "item");
  if (typeof item.name !== "string" || !item.name.trim()) throw new Error("Supply an invoice line item name.");
  const net = kobo(line.line_extension_amount, "line extension");
  const price = object(line.price, "price");
  if (
    net === 0n || line.invoiced_quantity !== 1 || price.base_quantity !== 1 || kobo(price.price_amount, "unit price") !== net ||
    kobo(total.line_extension_amount, "line extension total") !== net || kobo(total.tax_exclusive_amount, "tax-exclusive total") !== net
  ) throw new Error("The line price and net total must agree.");

  const tax = single(data.tax_total, "tax total");
  const row = single(tax.tax_subtotal, "tax subtotal");
  const rate = object(row.tax_category, "tax_category");
  if (rate.id !== "STANDARD_VAT" || rate.percent !== 7.5) throw new Error("Use STANDARD_VAT at 7.5% for the MOCK demo.");
  const vat = vatFor(net);
  if (kobo(tax.tax_amount, "tax total") !== vat || kobo(row.tax_amount, "VAT subtotal") !== vat || kobo(row.taxable_amount, "VAT base") !== net) {
    throw new Error("VAT amount does not match the taxable amount.");
  }
  if (kobo(total.payable_amount, "payable amount") !== net + vat || kobo(total.tax_inclusive_amount, "tax-inclusive total") !== net + vat) {
    throw new Error("Net plus VAT must equal the payable total.");
  }
  return { irn, issue, due, ...quote(net) };
}

export interface StatusUpdate {
  payment_status: "PARTIAL" | "PAID" | "REJECTED";
  reference: string;
  /** NGN at the fixed MOCK FX rate. */
  amount?: number;
}

export function parseUpdate(body: unknown): StatusUpdate {
  const value = object(body);
  const { payment_status, reference, amount } = value;
  if (payment_status !== "PARTIAL" && payment_status !== "PAID" && payment_status !== "REJECTED") {
    throw new Error("Use PARTIAL, PAID or REJECTED.");
  }
  if (typeof reference !== "string" || !/^0x[\da-f]{64}$/i.test(reference)) throw new Error("The MOCK payment reference must be an Aevum transaction hash.");
  if (payment_status === "PARTIAL") {
    if (typeof amount !== "number" || !Number.isFinite(amount) || amount <= 0) throw new Error("PARTIAL needs a positive amount in NGN at the MOCK FX rate.");
    return { payment_status, reference, amount };
  }
  if (amount !== undefined) throw new Error("Send the amount only for PARTIAL.");
  return { payment_status, reference };
}

export function applyUpdate(current: PaymentStatus, update: StatusUpdate): PaymentStatus {
  if (current === "PENDING" || (current === "PARTIAL" && update.payment_status !== "REJECTED")) return update.payment_status;
  throw new Error("The cleared invoice cannot move to that payment status.");
}
