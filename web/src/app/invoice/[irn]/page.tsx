import Link from "next/link";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { validIrn } from "@paybyirn/nrs";
import { Split, State, TxLink, units } from "@/components/Receipt";
import { DemoError } from "@/lib/errors";
import { proof } from "@/lib/server/bridge";
import { createQr } from "@/lib/server/mock-nrs";

export const metadata = { title: "Invoice proof" };
export const maxDuration = 120;

export default async function Invoice({ params }: { params: Promise<{ irn: string }> }) {
  await connection();
  const { irn } = await params;
  if (!validIrn(irn)) notFound();
  const state = await proof(irn).catch(error => {
    if (error instanceof DemoError && error.status === 404) notFound();
    return null;
  });
  if (!state) return <main className="shell inner"><h1>Invoice proof</h1><p className="banner failure">The testnet index is unavailable. Refresh in a moment.</p></main>;
  const qr = await createQr(irn, Number(state.invoice.issuedAt)).catch(() => null);
  const { invoice, confirmation } = state;
  return (
    <main className="shell inner">
      <div className="page-heading">
        <Link href="/demo" className="breadcrumb">← Demo</Link>
        <h1>Invoice proof</h1>
        <p className="mono long">{irn}</p>
      </div>
      <div className="proof-grid">
        <section className="panel padded">
          <div className="between wrap"><h2>Cleared terms</h2><State status={confirmation.payment_status} /></div>
          <p className="muted">Bisi Print &amp; Pack Ltd → Lekki Fresh Juice Co. · Fictional demo</p>
          <Split net={invoice.net} vat={invoice.vat} />
          <div className="data-row"><span>Paid in tUSD8</span><strong>{units(invoice.paid)}</strong></div>
          <div className="data-row"><span>Remaining in tUSD8</span><strong>{units(invoice.net + invoice.vat - invoice.paid)}</strong></div>
          <div className="data-row"><span>Registered on-chain</span><TxLink tx={state.registration} /></div>
        </section>
        <section className="panel padded">
          <h2>MOCK NRS record</h2>
          {qr && <img width={160} height={160} className="qr invoice-qr" src={qr.image} alt="Encrypted MOCK NRS QR code" />}
          <details><summary>MOCK confirmation response</summary><pre>{JSON.stringify(confirmation, null, 2)}</pre></details>
          {state.vatPostpayment && <details><summary>MOCK VAT post-payment report</summary><pre>{JSON.stringify(state.vatPostpayment, null, 2)}</pre></details>}
        </section>
      </div>
      <section className="panel padded spacing-top">
        <h2>Payment history</h2>
        {state.payments.length ? state.payments.map((item, i) => {
          const update = state.updates[i];
          return <div key={update.reference + ":" + update.logIndex} className="data-row wrap">
            <span><State status={item.paymentStatus} /> <strong>{units(item.amount ?? 0n)} tUSD8</strong></span>
            <span className="fine">MOCK write-back {update.payment_status}</span>
            <TxLink tx={item} />
          </div>;
        }) : <p className="muted">No payment has been recorded for this IRN.</p>}
      </section>
    </main>
  );
}
