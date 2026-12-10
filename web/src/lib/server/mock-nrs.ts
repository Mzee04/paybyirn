import "server-only";
import QRCode from "qrcode";
import {
  BUSINESS_ID, SERVICE_ID, makeInvoice, mockLabel, object, parseUpdate, validateInvoice, validIrn, type Preset,
} from "@paybyirn/nrs";
import { qrCodec } from "@paybyirn/nrs/qr";
import { clearanceTypes, irnHash, settlementDomain } from "../typed-data";
import { network } from "../env";
import { DemoError } from "../errors";
import { client, settlement, account, roleAddress } from "./chain";
import { proof } from "./bridge";

const mockValidation = <T>(f: () => T): T => {
  try { return f(); } catch (error) {
    throw new DemoError(error instanceof Error ? error.message : "Check the MOCK payload.");
  }
};

export function checkInvoice(body: unknown) {
  return mockValidation(() => validateInvoice(body));
}

export async function checkIrn(body: unknown) {
  const { invoice_reference: reference, business_id: business, irn } = mockValidation(() => object(body));
  if (!validIrn(irn) || business !== BUSINESS_ID || reference !== irn.split("-")[0] || irn.split("-")[1] !== SERVICE_ID) {
    throw new DemoError("The IRN, invoice reference or MOCK taxpayer registration does not match.");
  }
  const current = await client.readContract({ ...settlement(), functionName: "invoiceOf", args: [irnHash(irn)] });
  if (current.status !== 0 || (pending.get(irn)?.expires ?? 0) > Date.now()) throw new DemoError("This IRN is already registered.", 409);
  return { code: 200, ok: true };
}

function codec() {
  const key = process.env.MOCK_NRS_RSA_PRIVATE_KEY;
  if (!key) throw new DemoError("The MOCK QR key is not configured.", 503);
  return qrCodec(key);
}

export async function createQr(irn: string, time: number) {
  const { encrypted, proof } = codec().encrypt(irn, time);
  const image = await QRCode.toDataURL(encrypted, { errorCorrectionLevel: "M", width: 306, margin: 3 });
  return { _mock: mockLabel, image, encrypted, proof };
}

export function verifyQr(body: unknown) {
  const { encrypted, proof } = mockValidation(() => object(body));
  const keys = codec();
  return mockValidation(() => keys.verify(encrypted, proof));
}

export async function signInvoice(body: unknown) {
  const checked = checkInvoice(body);
  const data = mockValidation(() => object(body));
  const reference = checked.irn.split("-")[0];
  await checkIrn({ irn: checked.irn, invoice_reference: reference, business_id: data.business_id });
  const supplier = mockValidation(() => object(data.accounting_supplier_party));
  const customer = mockValidation(() => object(data.accounting_customer_party));
  const fixture = (["small", "over-cap"] as Preset[]).map(preset => makeInvoice(reference, checked.issue, checked.due, preset));
  if (supplier.tin !== fixture[0].accounting_supplier_party.tin ||
      customer.tin !== fixture[0].accounting_customer_party.tin ||
      !fixture.some(item => item.legal_monetary_total.payable_amount === object(data.legal_monetary_total).payable_amount)) {
    throw new DemoError("MOCK clearance is limited to the two demo quotes and the fictional demo taxpayers.");
  }
  const terms = {
    seller: roleAddress("SUPPLIER"),
    buyer: roleAddress("TREASURY_OWNER"),
    net: checked.net,
    vat: checked.vat,
    vatBps: 750,
    issuedAt: BigInt(Date.parse(checked.issue) / 1000),
    dueAt: BigInt(Date.parse(checked.due) / 1000),
  };
  const attestor = account("CLEARANCE_SIGNER");
  const signature = await attestor.signTypedData({
    domain: settlementDomain(network.chain.id, settlement().address),
    types: clearanceTypes,
    primaryType: "Clearance",
    message: { irnHash: irnHash(checked.irn), ...terms },
  });
  const qr = await createQr(checked.irn, Math.floor(Date.now() / 1000));
  const now = Date.now();
  for (const [irn, record] of pending) if (record.expires < now) pending.delete(irn);
  if ((pending.get(checked.irn)?.expires ?? 0) > now) throw new DemoError("This IRN is already signed.", 409);
  pending.set(checked.irn, { issue_date: checked.issue, due_date: checked.due, expires: now + 3_600_000 });
  return {
    _mock: mockLabel,
    irn: checked.irn,
    qr_code: qr,
    clearance: { signer: attestor.address, signature, terms },
  };
}

export async function mockPatch(irn: string, body: unknown) {
  const update = mockValidation(() => parseUpdate(body));
  const state = await proof(irn);
  if (!state.updates.some(event => event.reference === update.reference &&
      event.payment_status === update.payment_status && event.amount === update.amount)) {
    throw new DemoError("The MOCK write-back does not match an event for this IRN.", 409);
  }
  return { accepted: true, ...update, current_status: state.confirmation.payment_status };
}

type PendingClearance = { issue_date: string; due_date: string; expires: number };
const pending = new Map<string, PendingClearance>();

export async function mockConfirm(irn: string) {
  try {
    return (await proof(irn)).confirmation;
  } catch (error) {
    const item = pending.get(irn);
    if (!(error instanceof DemoError) || error.status !== 404 || !item || item.expires <= Date.now()) throw error;
    return {
      _mock: mockLabel,
      entry_status: "CLEARED",
      payment_status: "PENDING",
      issue_date: item.issue_date,
      due_date: item.due_date,
      transmitted: false,
      delivered: false,
      last_reference: null,
    };
  }
}
