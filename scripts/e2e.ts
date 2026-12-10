import { strict as assert } from "node:assert";
import { performance } from "node:perf_hooks";
import { createPublicClient, decodeFunctionData, hashTypedData, http, type Hash } from "viem";
import { aevumTestnet, localAnvil, aevumFork, txUrl } from "../packages/aevum/src/chain.ts";
import { settlementAbi } from "../web/src/lib/settlement-abi.ts";
import { clearanceTypes, irnHash, payOrderTypes, settlementDomain } from "../web/src/lib/typed-data.ts";

const base = (process.env.BASE_URL || "http://127.0.0.1:3018").replace(/\/$/, "");
const mode = process.env.PROOF_NETWORK || "aevum";
const chain = { aevum: aevumTestnet, local: localAnvil, fork: aevumFork }[mode];
if (!chain) throw new Error("Use PROOF_NETWORK=aevum, local or fork.");
const rpc = createPublicClient({ chain, transport: http() });
const admin = process.env.CRON_SECRET;
const deployedCommit = process.env.DEPLOYED_COMMIT;
const rows: { label: string; hash: Hash; status: string; gas: bigint; block: bigint }[] = [];

async function request(path: string, body?: object, method = body ? "POST" : "GET", authorized = false) {
  const response = await fetch(base + path, {
    method,
    headers: {
      ...(body ? { "Content-Type": "application/json" } : {}),
      ...(authorized ? { Authorization: "Bearer " + admin } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(120_000),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(path + " " + response.status + " " + (result.error || "Request failed"));
  return result;
}

async function record(label: string, item: { hash: Hash; gasUsed?: string }, expected = "success") {
  const receipt = await rpc.getTransactionReceipt({ hash: item.hash });
  assert.equal(receipt.status, expected, label);
  if (item.gasUsed) assert.equal(receipt.gasUsed.toString(), item.gasUsed);
  rows.push({ label, hash: item.hash, status: expected, gas: receipt.gasUsed, block: receipt.blockNumber });
  console.error(label, expected, receipt.gasUsed.toString(), receipt.transactionHash);
}

const status = await request("/api/health");
assert.equal(status.chainId, chain.id);
assert.equal(await rpc.getChainId(), chain.id);
assert.equal(status.ready, true, "Demo health check");

const reserveBefore = BigInt((await request("/api/ledger")).vat);
const grant = await request("/api/treasury/grant", {});
await record("Grant AP key", grant);
const issueStart = performance.now();
const issued = await request("/api/invoice/issue", { preset: "small" });
const issueMs = Math.round(performance.now() - issueStart);
assert.match(issued._mock, /MOCK/);
assert.match(issued.irn, /^[A-Z\d]+-PBIRN001-\d{8}$/);
await record("Register cleared invoice", issued);
const pending = await request("/mock-nrs/api/v1/invoice/confirm/" + issued.irn);
assert.equal(pending.payment_status, "PENDING");
const verified = await request("/mock-nrs/api/v1/qr/verify", {
  encrypted: issued.qr.encrypted, proof: issued.qr.proof,
});
assert.equal(verified.irn, issued.irn);

const payStart = performance.now();
const paid = await request("/api/pay", { irn: issued.irn });
const payMs = Math.round(performance.now() - payStart);
assert.equal(paid.split.netPart, "400000");
assert.equal(paid.split.vatPart, "30000");
assert.equal(paid.status, "PAID");
assert.equal(paid.update?.reference, paid.hash);
await record("Settle invoice", paid);
const state = await request("/mock-nrs/api/v1/invoice/confirm/" + issued.irn);
assert.equal(state.payment_status, "PAID");
assert.equal(state.last_reference, paid.hash);

const [registeredTx, paidTx] = await Promise.all([
  rpc.getTransaction({ hash: issued.hash }), rpc.getTransaction({ hash: paid.hash }),
]);
assert(registeredTx.to && paidTx.to === registeredTx.to);
const contract = { address: registeredTx.to, abi: settlementAbi } as const;
const typeDomain = settlementDomain(chain.id, contract.address);
const registration = decodeFunctionData({ abi: settlementAbi, data: registeredTx.input });
assert.equal(registration.functionName, "registerInvoice");
const [irn, terms] = registration.args;
assert.equal(irn, issued.irn);
const order = decodeFunctionData({ abi: settlementAbi, data: paidTx.input });
assert.equal(order.functionName, "payWithOrder");
const [payOrder] = order.args;
assert.equal(
  await rpc.readContract({ ...contract, functionName: "clearanceDigest", args: [terms, irnHash(irn)] }),
  hashTypedData({ domain: typeDomain, types: clearanceTypes, primaryType: "Clearance", message: { ...terms, irnHash: irnHash(irn) } }),
);
assert.equal(
  await rpc.readContract({ ...contract, functionName: "orderDigest", args: [payOrder] }),
  hashTypedData({ domain: typeDomain, types: payOrderTypes, primaryType: "PayOrder", message: payOrder }),
);

const invalid = [
  ["tamper", "BadClearance", "Edited cleared terms"],
  ["rate", "VatRateNotAllowed", "Disallowed VAT rate"],
  ["double-pay", "NotPayable", "Double payment"],
  ["over-cap", "OverPerInvoiceCap", "Over-cap payment"],
  ["revoked", "KeyNotActive", "Payment with revoked key"],
] as const;
for (const [fixture, code, label] of invalid) {
  const result = await request("/api/break", { attack: fixture, irn: issued.irn });
  assert.equal(result.code, code);
  for (const [index, setup] of (result.setup ?? []).entries()) {
    const name = fixture === "revoked" && index === 0 ? "Revoke AP key" : "Register negative-test invoice";
    await record(name, setup);
  }
  await record(label, result, "reverted");
}
const remitted = await request("/api/vat/remit", {});
assert.equal(BigInt(remitted.amount), reserveBefore + 30_000n);
await record("Remit VAT to MOCK collection", remitted);

if (admin) {
  const patch = { payment_status: "PAID", reference: paid.hash };
  const first = await request("/mock-nrs/api/v1/invoice/update/" + irn, patch, "PATCH", true);
  const repeated = await request("/mock-nrs/api/v1/invoice/update/" + irn, patch, "PATCH", true);
  assert.deepEqual(first, repeated);
  const proof = await request("/api/invoice/proof?irn=" + irn);
  const report = await request("/mock-nrs/api/v1/vat/postpayment", { irn, ...proof.vatPostpayment }, "POST", true);
  assert.equal(report.accepted, true);
  assert.equal((await request("/api/bridge/sync", {}, "POST", true)).projectedUpdates >= 1, true);
}

const real = mode === "aevum";
console.log("# " + (real ? "Aevum testnet proof" : "Local run evidence"));
console.log("");
console.log("Chain " + chain.id + " · " + (real ? "Real tUSD8 on Aevum testnet" : "Local verification only. These hashes are not Aevum testnet evidence."));
console.log("");
if (deployedCommit && /^[a-f0-9]{40}$/.test(deployedCommit)) {
  console.log("- Deployed source commit `" + deployedCommit + "`");
}
console.log("- Demo " + new URL(base).origin);
console.log("- IRN `" + irn + "`");
console.log("- InvoiceSettlement `" + contract.address + "`");
console.log("- Issue API round trip " + issueMs + " ms. Payment API round trip to MOCK PAID " + payMs + " ms.");
console.log("- Solidity and viem clearance and payment digests matched. The encrypted MOCK QR decoded to the same IRN.");
console.log("");
console.log("| Action | Outcome | Gas used | Block | Transaction |");
console.log("|---|---|---:|---:|---|");
for (const row of rows) {
  const hash = real ? "[" + row.hash.slice(0, 12) + "…](" + txUrl(row.hash) + ")" : "`" + row.hash + "`";
  console.log("| " + [row.label, row.status, row.gas, row.block, hash].join(" | ") + " |");
}
