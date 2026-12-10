import "server-only";
import { randomBytes } from "node:crypto";
import { AEVUM_LEGACY_GAS_PRICE, broadcastLegacy, erc20Abi } from "@aevum-kit/aevum";
import { encodeFunctionData, parseEventLogs, type Abi, type ContractFunctionArgs, type Hex } from "viem";
import { makeInvoice, mockLabel, presets, vatFor, type Preset } from "@paybyirn/nrs";
import { network } from "../env";
import { DemoError, explain, revertName } from "../errors";
import { settlementAbi } from "../settlement-abi";
import { irnHash, payOrderTypes, settlementDomain } from "../typed-data";
import { client, account, mined, roleAddress, sender, settlement, successful, tokenAddress, transaction, type Role } from "./chain";
import { proof, readInvoice } from "./bridge";
import { mockPatch, signInvoice } from "./mock-nrs";

const KEY_PER_INVOICE = 1_000_000n;
const KEY_PER_DAY = 5_000_000n;
const KEY_TTL = 86_400n;
const ORDER_TTL = 120n;
const sendAevum = (role: Role, address: NonNullable<typeof network.settlement>, data: Hex, gas: bigint) =>
  broadcastLegacy({
    client, account: account(role), chainId: 44005, to: address, data, gas, gasPrice: AEVUM_LEGACY_GAS_PRICE,
  });

type Write = "registerInvoice" | "payWithOrder" | "grantKey" | "revokeKey" | "remitVat";
type Args<F extends Write> = ContractFunctionArgs<typeof settlementAbi, "nonpayable", F>;
type WalletRole = "RELAYER" | "TREASURY_OWNER";

const txRole: Record<Write, WalletRole> = {
  registerInvoice: "RELAYER",
  payWithOrder: "RELAYER",
  remitVat: "RELAYER",
  grantKey: "TREASURY_OWNER",
  revokeKey: "TREASURY_OWNER",
};

async function write<F extends Write>(functionName: F, args: NoInfer<Args<F>>, expectedRevert?: string) {
  const wallet = await sender(txRole[functionName]);
  const call = { ...settlement(), account: wallet.account, abi: settlementAbi as Abi, functionName: functionName as string, args: args as readonly unknown[] };
  let simulated: unknown;
  try {
    await client.simulateContract(call);
  } catch (error) {
    if (!expectedRevert || revertName(error) !== expectedRevert) throw error;
    simulated = error;
  }
  if (expectedRevert && !simulated) throw new DemoError("The fixture did not reject in simulation, so no transaction was sent.", 409);
  const hash = network.chain.id === 44005
    ? await sendAevum(txRole[functionName], call.address, encodeFunctionData(call), 500_000n)
    : await wallet.writeContract({ ...call, type: "legacy", ...(expectedRevert ? { gas: 500_000n } : {}) });
  if (!expectedRevert) return { receipt: await successful(hash), reason: undefined };
  const receipt = await mined(hash);
  if (receipt.status !== "reverted") throw new DemoError("The negative test unexpectedly succeeded. Inspect transaction " + hash, 500);
  return { receipt, reason: explain(simulated) };
}

// Orders use a short server-side window and the contract enforces it with the chain clock.
const now = async () => network.chain.id === 44005
  ? BigInt(Math.floor(Date.now() / 1000))
  : (await client.getBlock({ blockTag: "latest" })).timestamp;
const hexNonce = () => ("0x" + randomBytes(32).toString("hex")) as Hex;

async function draft(preset: Preset) {
  const timestamp = await now();
  const isoDate = (seconds: bigint) => new Date(Number(seconds) * 1000).toISOString().slice(0, 10);
  const reference = "BIRN" + randomBytes(8).toString("hex").toUpperCase();
  const invoice = makeInvoice(reference, isoDate(timestamp), isoDate(timestamp + 7n * 86_400n), preset);
  return { invoice, clearance: await signInvoice(invoice) };
}

export async function issue(preset: unknown) {
  if (preset === undefined) preset = "small";
  if (typeof preset !== "string" || !Object.hasOwn(presets, preset)) throw new DemoError("Choose the Small or Over-cap demo invoice.");
  const { invoice, clearance } = await draft(preset as Preset);
  const { receipt } = await write("registerInvoice", [invoice.irn, clearance.clearance.terms, clearance.clearance.signature]);
  return {
    _mock: mockLabel,
    irn: invoice.irn,
    invoice,
    qr: clearance.qr_code,
    terms: clearance.clearance.terms,
    status: "PENDING",
    ...transaction(receipt.transactionHash, receipt.gasUsed),
  };
}

async function signOrder(irn: string, buyer: Args<"payWithOrder">[0]["buyer"], amount: bigint, applyVatCredit: boolean) {
  const order = { irnHash: irnHash(irn), buyer, amount, applyVatCredit, deadline: await now() + ORDER_TTL, nonce: hexNonce() };
  const signature = await account("AP").signTypedData({
    domain: settlementDomain(network.chain.id, settlement().address),
    types: payOrderTypes,
    primaryType: "PayOrder",
    message: order,
  });
  return [order, signature] as const;
}

export async function pay(irn: unknown, requested: unknown, credit: unknown) {
  const { invoice } = await readInvoice(irn);
  if (invoice.buyer.toLowerCase() !== roleAddress("TREASURY_OWNER").toLowerCase()) throw new DemoError("Only the demo treasury can use this route.");
  if (invoice.status !== 1 && invoice.status !== 2) throw new DemoError("This invoice is already paid or has been rejected.", 409);
  if (credit !== undefined && typeof credit !== "boolean") throw new DemoError("Use true or false for the VAT credit setting.");
  const remaining = invoice.net + invoice.vat - invoice.paid;
  // Request values never go into signed orders. The two allowed instalment sizes are derived from the cleared record.
  const half = invoice.status === 1 && remaining > 1n ? remaining / 2n : undefined;
  if (requested !== undefined && requested !== remaining.toString() && requested !== half?.toString()) {
    throw new DemoError("Use the cleared balance or the exact first-half amount in base units.");
  }
  const amount = requested === half?.toString() && half !== undefined ? half : remaining;
  const args = await signOrder(irn as string, invoice.buyer, amount, credit === true);
  const { receipt } = await write("payWithOrder", args);
  const [event] = parseEventLogs({ abi: settlementAbi, eventName: "InvoicePaid", logs: receipt.logs });
  if (!event) throw new DemoError("The payment mined, but its settlement event could not be read.", 503);
  let update: Awaited<ReturnType<typeof mockPatch>> | undefined;
  try {
    const state = await proof(irn as string, receipt.blockNumber);
    const chainUpdate = state.updates.find(item => item.reference === receipt.transactionHash && item.logIndex === event.logIndex);
    if (chainUpdate) update = await mockPatch(irn as string, chainUpdate);
  } catch {
    // The transfer has already mined. A refresh or the bridge job will replay the write-back.
  }
  return {
    _mock: mockLabel,
    irn,
    split: event.args,
    status: event.args.status === 3 ? "PAID" : "PARTIAL",
    update: update ?? null,
    ...transaction(receipt.transactionHash, receipt.gasUsed),
  };
}

export async function treasury() {
  const buyer = roleAddress("TREASURY_OWNER");
  const key = roleAddress("AP");
  const [grant, spent, timestamp] = await Promise.all([
    client.readContract({ ...settlement(), functionName: "keyOf", args: [buyer, key] }),
    client.readContract({ ...settlement(), functionName: "spentToday", args: [buyer, key] }),
    now(),
  ]);
  return { buyer, key, grant, spent, status: !grant.active ? "Revoked" : grant.expiry <= timestamp ? "Expired" : "Active" };
}

export async function grant() {
  const { receipt } = await write("grantKey", [roleAddress("AP"), KEY_PER_INVOICE, KEY_PER_DAY, await now() + KEY_TTL]);
  return { ...await treasury(), ...transaction(receipt.transactionHash, receipt.gasUsed) };
}

export async function revoke() {
  const { receipt } = await write("revokeKey", [roleAddress("AP")]);
  return { ...await treasury(), ...transaction(receipt.transactionHash, receipt.gasUsed) };
}

export async function runBreak(attack: unknown, paidIrn: unknown) {
  if (attack === "tamper" || attack === "rate") {
    const { invoice, clearance: { clearance } } = await draft("small");
    const changed = {
      ...clearance.terms,
      net: attack === "tamper" ? clearance.terms.net / 10n : clearance.terms.net,
      vatBps: attack === "rate" ? 1000 : clearance.terms.vatBps,
    };
    changed.vat = vatFor(changed.net, BigInt(changed.vatBps));
    const signature = attack === "tamper" ? clearance.signature : await account("AP").signMessage({ message: "MOCK invalid clearance fixture" });
    const code = attack === "tamper" ? "BadClearance" : "VatRateNotAllowed";
    const { receipt, reason } = await write("registerInvoice", [invoice.irn, changed, signature], code);
    return { code, reason, irn: invoice.irn, ...transaction(receipt.transactionHash, receipt.gasUsed) };
  }

  if (attack !== "double-pay" && attack !== "over-cap" && attack !== "revoked") throw new DemoError("Choose a demo negative test.");
  let irn: string;
  const setup = [];
  if (attack === "double-pay") {
    const { invoice } = await readInvoice(paidIrn);
    if (invoice.status !== 3 || invoice.buyer.toLowerCase() !== roleAddress("TREASURY_OWNER").toLowerCase()) {
      throw new DemoError("Pay the demo invoice before trying a second payment.");
    }
    irn = paidIrn as string;
  } else {
    const current = await treasury();
    if (attack === "over-cap" && current.status !== "Active") throw new DemoError("Grant the demo AP key before checking the cap.");
    if (attack === "revoked" && current.status === "Active") setup.push(await revoke());
    const issued = await issue(attack === "over-cap" ? "over-cap" : "small");
    irn = issued.irn;
    setup.push({ hash: issued.hash, explorer: issued.explorer, gasUsed: issued.gasUsed });
  }
  const { invoice } = await readInvoice(irn);
  const code = { "double-pay": "NotPayable", "over-cap": "OverPerInvoiceCap", revoked: "KeyNotActive" }[attack];
  const args = await signOrder(irn, invoice.buyer, invoice.net + invoice.vat, false);
  const { receipt, reason } = await write("payWithOrder", args, code);
  return { code, reason, irn, setup, ...transaction(receipt.transactionHash, receipt.gasUsed) };
}

export async function remit() {
  const { receipt } = await write("remitVat", [roleAddress("SUPPLIER")]);
  const [event] = parseEventLogs({ abi: settlementAbi, eventName: "VatRemitted", logs: receipt.logs });
  return { _mock: mockLabel, amount: event?.args.amount, ...transaction(receipt.transactionHash, receipt.gasUsed) };
}

async function sweep(role: Role) {
  const from = roleAddress(role);
  const to = roleAddress("TREASURY_OWNER");
  const token = await tokenAddress();
  const amount = await client.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [from] });
  if (amount === 0n || from.toLowerCase() === to.toLowerCase()) return null;
  const wallet = await sender(role);
  const call = { account: wallet.account, address: token, abi: erc20Abi, functionName: "transfer", args: [to, amount] } as const;
  await client.simulateContract(call);
  const hash = network.chain.id === 44005
    ? await sendAevum(role, token, encodeFunctionData(call), 300_000n)
    : await wallet.writeContract({ ...call, type: "legacy" });
  const receipt = await successful(hash);
  return { role, amount, ...transaction(receipt.transactionHash, receipt.gasUsed) };
}

export async function recycle() {
  const collection = await client.readContract({ ...settlement(), functionName: "nrsCollection" });
  if (collection.toLowerCase() !== account("COLLECTION").address.toLowerCase() ||
      roleAddress("COLLECTION").toLowerCase() !== collection.toLowerCase() ||
      roleAddress("SUPPLIER").toLowerCase() !== account("SUPPLIER").address.toLowerCase()) {
    throw new DemoError("Demo recycling wallets do not match the configured recipients.", 503);
  }
  const vat = await client.readContract({ ...settlement(), functionName: "vatBalance", args: [roleAddress("SUPPLIER")] });
  const remitted = vat > 0n ? await remit() : null;
  return { remitted, transfers: [await sweep("SUPPLIER"), await sweep("COLLECTION")].filter(Boolean) };
}

export async function health() {
  const bundlerUrl = process.env.BUNDLER_URL || "https://bundler.qday.info";
  const bundler = (network.chain.id === 44005 ? fetch(bundlerUrl, {
    method: "POST",
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "eth_supportedEntryPoints", params: [] }),
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(2500),
    cache: "no-store",
  }).then(response => response.json()).then(body => Array.isArray(body.result)).catch(() => false) : Promise.resolve(false));
  const token = await tokenAddress();
  const [chainId, block, relayerGas, treasuryTokens, code, bundlerReachable] = await Promise.all([
    client.getChainId(), client.getBlockNumber(),
    client.getBalance({ address: roleAddress("RELAYER") }),
    client.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [roleAddress("TREASURY_OWNER")] }),
    network.settlement ? client.getCode({ address: network.settlement }) : undefined,
    bundler,
  ]);
  const codePresent = Boolean(code && code !== "0x");
  return {
    ready: codePresent && chainId === network.chain.id && relayerGas >= 10n ** 15n && treasuryTokens >= 430_000n,
    chainId, block, relayerGas, treasuryTokens, codePresent, bundlerReachable,
  };
}
