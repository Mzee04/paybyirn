import "server-only";
import { getLogsChunked } from "@aevum-kit/aevum";
import { applyUpdate, makeInvoice, mockLabel, parseUpdate, MOCK_FX_NGN, PAYMENT_STATUSES, presets, quote, validIrn, type PaymentStatus } from "@paybyirn/nrs";
import { getAbiItem, type Hex } from "viem";
import { network } from "../env";
import { DemoError } from "../errors";
import { settlementAbi } from "../settlement-abi";
import { irnHash } from "../typed-data";
import { client, roleAddress, settlement, transaction } from "./chain";

const registrationEvent = getAbiItem({ abi: settlementAbi, name: "InvoiceRegistered" });
const paymentEvent = getAbiItem({ abi: settlementAbi, name: "InvoicePaid" });
const rejectionEvent = getAbiItem({ abi: settlementAbi, name: "InvoiceRejected" });
const remitEvent = getAbiItem({ abi: settlementAbi, name: "VatRemitted" });

function scan<E extends typeof registrationEvent | typeof paymentEvent | typeof rejectionEvent | typeof remitEvent>(
  event: E, fromBlock: bigint, toBlock: bigint,
) {
  return getLogsChunked(client, { address: settlement().address, event, fromBlock, toBlock });
}

function scanEvents(from: bigint, to: bigint) {
  return Promise.all([scan(registrationEvent, from, to), scan(paymentEvent, from, to), scan(rejectionEvent, from, to), scan(remitEvent, from, to)]);
}

type EventIndex = Awaited<ReturnType<typeof scanEvents>>;
type Snapshot = { end: bigint; events: EventIndex };
let cache: Snapshot | undefined;
let loading: Promise<Snapshot> | undefined;

async function refreshIndex(minimum?: bigint) {
  settlement();
  for (let attempt = 0; attempt < 2; attempt++) {
    loading ??= (async () => {
      const head = await client.getBlockNumber({ cacheTime: 0 });
      const deployBlock = network.deployBlock!;
      if (cache?.end === head) return cache;
      const start = cache && cache.end - 6n > deployBlock ? cache.end - 6n : deployBlock;
      const [registrations, payments, rejections, remits] = await scanEvents(start, head);
      const old = cache?.events;
      cache = {
        end: head,
        events: [
          [...(old?.[0].filter(event => event.blockNumber! < start) ?? []), ...registrations],
          [...(old?.[1].filter(event => event.blockNumber! < start) ?? []), ...payments],
          [...(old?.[2].filter(event => event.blockNumber! < start) ?? []), ...rejections],
          [...(old?.[3].filter(event => event.blockNumber! < start) ?? []), ...remits],
        ],
      };
      return cache;
    })().finally(() => { loading = undefined; });
    const snapshot = await loading;
    if (minimum === undefined || snapshot.end >= minimum) return snapshot;
  }
  throw new DemoError("The chain index is catching up. Refresh the invoice shortly.", 503);
}

export async function readInvoice(irn: unknown) {
  if (!validIrn(irn)) throw new DemoError("Enter an IRN in the format shown on the invoice.");
  const hash = irnHash(irn);
  const invoice = await client.readContract({ ...settlement(), functionName: "invoiceOf", args: [hash] });
  if (invoice.status === 0) throw new DemoError("No cleared invoice was found for this IRN.", 404);
  return { hash, invoice };
}

function date(epoch: bigint) {
  return new Date(Number(epoch) * 1000).toISOString().slice(0, 10);
}

function paymentUpdates(events: EventIndex, hash: Hex) {
  const payments = events[1].filter(event => event.args.irnHash === hash && event.args.status !== undefined);
  const rejected = events[2].find(event => event.args.irnHash === hash);
  let status: PaymentStatus = "PENDING";
  const seen = new Set<string>();
  const updates = payments.flatMap(event => {
    const id = event.transactionHash + ":" + event.logIndex;
    if (seen.has(id)) return [];
    seen.add(id);
    const paymentStatus = PAYMENT_STATUSES[event.args.status!];
    const update = parseUpdate({
      payment_status: paymentStatus,
      reference: event.transactionHash,
      ...(paymentStatus === "PARTIAL" ? { amount: Number(event.args.amount! * MOCK_FX_NGN) / 1_000_000 } : {}),
    });
    status = applyUpdate(status, update);
    return [{ ...update, logIndex: event.logIndex, ...transaction(event.transactionHash!) }];
  });
  if (rejected?.transactionHash) {
    const update = parseUpdate({ payment_status: "REJECTED", reference: rejected.transactionHash });
    status = applyUpdate(status, update);
    updates.push({ ...update, logIndex: rejected.logIndex, ...transaction(rejected.transactionHash) });
  }
  return { payments, status, updates };
}

export async function proof(irn: string, minimum?: bigint) {
  const [{ hash, invoice }, { events }] = await Promise.all([readInvoice(irn), refreshIndex(minimum)]);
  const registration = events[0].find(event => event.args.irnHash === hash);
  if (!registration?.transactionHash) throw new DemoError("This registration is still being indexed. Refresh in a moment.", 503);
  const { payments, status, updates } = paymentUpdates(events, hash);
  const issueDate = date(invoice.issuedAt);
  const dueDate = date(invoice.dueAt);
  const preset = invoice.net === quote(presets["over-cap"]).net ? "over-cap" : "small";
  const invoiceJson = makeInvoice(irn.split("-")[0], issueDate, dueDate, preset);
  const supplierTin = invoiceJson.accounting_supplier_party.tin;
  const buyerTin = invoiceJson.accounting_customer_party.tin;
  return {
    irn, invoice, invoiceJson,
    registration: transaction(registration.transactionHash),
    payments: payments.map(event => ({
      ...event.args, paymentStatus: PAYMENT_STATUSES[event.args.status!], ...transaction(event.transactionHash!),
    })),
    updates,
    confirmation: {
      _mock: mockLabel,
      entry_status: "CLEARED",
      payment_status: status,
      issue_date: issueDate,
      due_date: dueDate,
      transmitted: true,
      delivered: true,
      last_reference: updates.at(-1)?.reference ?? null,
    },
    vatPostpayment: status === "PAID" ? {
      _mock: mockLabel,
      note: "MOCK payload shape unverified. Amounts in tUSD8 base units.",
      supplier_tin: supplierTin,
      beneficiary_tin: buyerTin,
      base_amount: invoice.net.toString(),
      vat_amount: invoice.vat.toString(),
      vat_rate: invoice.vatBps / 100,
      reference: updates.at(-1)!.reference,
    } : null,
  };
}

export async function sync() {
  const { end, events } = await refreshIndex();
  const hashes = new Set(events[0].map(event => event.args.irnHash).filter((hash): hash is Hex => !!hash));
  let writes = 0;
  for (const hash of hashes) writes += paymentUpdates(events, hash).updates.length;
  return { block: end, projectedUpdates: writes, _mock: mockLabel };
}

export async function ledger() {
  const seller = roleAddress("SUPPLIER");
  const [snapshot, vat] = await Promise.all([
    refreshIndex(),
    client.readContract({ ...settlement(), functionName: "vatBalance", args: [seller] }),
  ]);
  const [registered, paid, , remitted] = snapshot.events;
  return {
    registered: registered.length,
    paid: paid.filter(event => event.args.status === 3).length,
    remitted: remitted.reduce((total, event) => total + (event.args.amount ?? 0n), 0n),
    vat, seller,
    collection: await client.readContract({ ...settlement(), functionName: "nrsCollection" }),
    recent: [
      ...registered.map(event => ({ ...event, label: "Invoice registered", irn: event.args.irn, irnHash: event.args.irnHash, amount: undefined })),
      ...paid.map(event => ({ ...event, label: event.args.status === 3 ? "Invoice paid" : "Partial payment", irn: undefined, irnHash: event.args.irnHash, amount: event.args.amount })),
      ...remitted.map(event => ({ ...event, label: "VAT remitted to MOCK collection", irn: undefined, irnHash: undefined, amount: event.args.amount })),
    ].sort((a, b) => Number(b.blockNumber! - a.blockNumber!) || b.logIndex! - a.logIndex!).slice(0, 12).map(event => ({
      label: event.label,
      block: event.blockNumber,
      irn: event.irn ?? registered.find(r => r.args.irnHash === event.irnHash)?.args.irn,
      amount: event.amount,
      ...transaction(event.transactionHash!),
    })),
  };
}
