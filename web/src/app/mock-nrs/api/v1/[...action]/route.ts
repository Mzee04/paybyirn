import { object, validIrn } from "@paybyirn/nrs";
import { DemoError } from "@/lib/errors";
import { proof } from "@/lib/server/bridge";
import { checkInvoice, checkIrn, mockConfirm, mockPatch, signInvoice, verifyQr } from "@/lib/server/mock-nrs";
import { limit, readJson, requireAdmin } from "@/lib/server/rails";
import { respond } from "@/lib/server/response";

export const runtime = "nodejs";
export const maxDuration = 120;
type Context = { params: Promise<{ action: string[] }> };

export async function GET(request: Request, details: Context) {
  const { action } = await details.params;
  return respond(async () => {
    await limit(request, "mock");
    if (action.length === 3 && action[0] === "invoice" && action[1] === "confirm" && validIrn(action[2])) {
      return mockConfirm(action[2]);
    }
    throw new DemoError("This MOCK endpoint is unavailable.", 404);
  }, true);
}

export async function PATCH(request: Request, details: Context) {
  const { action } = await details.params;
  return respond(async () => {
    requireAdmin(request);
    if (action.length === 3 && action[0] === "invoice" && action[1] === "update" && validIrn(action[2])) {
      return mockPatch(action[2], await readJson(request));
    }
    throw new DemoError("This MOCK endpoint is unavailable.", 404);
  }, true);
}

export async function POST(request: Request, details: Context) {
  const { action } = await details.params;
  const path = action.join("/");
  return respond(async () => {
    await limit(request, "mock");
    const body = await readJson(request);
    if (path === "invoice/irn/validate") return checkIrn(body);
    if (path === "invoice/validate") {
      checkInvoice(body);
      return { status: true, message: "The MOCK invoice passed validation." };
    }
    if (path === "qr/verify") return verifyQr(body);
    requireAdmin(request);
    if (path === "invoice/sign") return signInvoice(body);
    if (path === "vat/postpayment") {
      let supplied: Record<string, unknown>;
      try { supplied = object(body); } catch { throw new DemoError("Send a JSON object."); }
      if (!validIrn(supplied.irn)) throw new DemoError("A valid demo IRN is required.");
      const { vatPostpayment } = await proof(supplied.irn);
      if (!vatPostpayment || !["supplier_tin", "beneficiary_tin", "base_amount", "vat_amount", "vat_rate", "reference"].every(field =>
        supplied[field] === vatPostpayment[field as keyof typeof vatPostpayment])) {
        throw new DemoError("The MOCK VAT report must match the settled invoice.", 409);
      }
      return { accepted: true, ...vatPostpayment };
    }
    throw new DemoError("This MOCK endpoint is unavailable.", 404);
  }, true, path === "invoice/sign" ? 201 : 200);
}
