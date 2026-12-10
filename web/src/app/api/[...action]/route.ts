import { mockLabel, object, validIrn } from "@paybyirn/nrs";
import { DemoError } from "@/lib/errors";
import { ledger, proof, sync } from "@/lib/server/bridge";
import { grant, health, issue, pay, recycle, remit, revoke, runBreak, treasury } from "@/lib/server/demo";
import { exclusive, limit, readJson, requireAdmin } from "@/lib/server/rails";
import { respond } from "@/lib/server/response";

export const runtime = "nodejs";
export const maxDuration = 120;
type Context = { params: Promise<{ action: string[] }> };

export async function GET(request: Request, details: Context) {
  const { action } = await details.params;
  const path = action.join("/");
  return respond(async () => {
    if (path === "health") return health();
    if (path === "ledger") return ledger();
    if (path === "treasury") return treasury();
    if (path === "invoice/proof") {
      const irn = new URL(request.url).searchParams.get("irn");
      if (!validIrn(irn)) throw new DemoError("Enter a valid IRN.");
      return proof(irn);
    }
    if (path === "bridge/sync" || path === "admin/recycle") {
      requireAdmin(request);
      return path === "bridge/sync" ? sync() : exclusive(recycle);
    }
    throw new DemoError("This demo endpoint is unavailable.", 404);
  });
}

export async function POST(request: Request, details: Context) {
  const { action } = await details.params;
  const path = action.join("/");
  return respond(async () => {
    if (path === "bridge/sync" || path === "admin/recycle") {
      requireAdmin(request);
      return path === "bridge/sync" ? sync() : exclusive(recycle);
    }
    // Browsers need a successful CORS preflight to send cross-origin JSON.
    // This API emits no CORS headers and refuses simple form submissions.
    if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
      throw new DemoError("Send an application/json request.", 415);
    }
    await limit(request, path === "break" ? "break" : "mutation");
    const input = await readJson(request);
    let body: Record<string, unknown>;
    try { body = object(input); } catch { throw new DemoError("Send a JSON object."); }
    return exclusive(async () => {
      switch (path) {
        case "invoice/issue": return issue(body.preset);
        case "pay": return pay(body.irn, body.amount, body.applyVatCredit);
        case "break": return { ...await runBreak(body.attack, body.irn), _mock: mockLabel };
        case "treasury/grant": return grant();
        case "treasury/revoke": return revoke();
        case "vat/remit": return remit();
        default: throw new DemoError("This demo endpoint is unavailable.", 404);
      }
    });
  });
}
