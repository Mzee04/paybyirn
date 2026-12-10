import Link from "next/link";
import { connection } from "next/server";
import { addressUrl } from "@aevum-kit/aevum";
import { State, units } from "@/components/Receipt";
import { network } from "@/lib/env";
import { ledger } from "@/lib/server/bridge";

export default async function Home() {
  await connection();
  const totals = await ledger().catch(() => null);
  return (
    <main className="shell home">
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><span className="pulse" /> INVOICE SETTLEMENT <span className="eyebrow-rule" /> AEVUM TESTNET</div>
          <h1>Every invoice.<br />A <em>provable</em> payment.</h1>
          <p>Pay a cleared Nigerian e-invoice by its IRN in tUSD8. The supplier receives the net, VAT is reserved on-chain, and the transaction hash follows the invoice back to MOCK NRS.</p>
          <div className="actions">
            <Link className="button primary" href="/demo">Try it in 2 minutes <span aria-hidden="true">↗</span></Link>
            <Link className="button ghost" href="/docs">How it works</Link>
          </div>
          <div className="hero-note">No wallet required <i /> <Link href="/mock-nrs">MOCK NRS</Link></div>
        </div>
        <aside className="hero-receipt" aria-label="Illustrative receipt">
          <div className="receipt-head"><span className="receipt-icon" aria-hidden="true">≡</span><div><strong>Settlement receipt</strong><span>MOCK NRS · SAMPLE</span></div><State status="PAID" /></div>
          <div className="receipt-body">
            <span className="field-label">Invoice reference number</span>
            <strong className="mono receipt-irn">BIRN0001-PBIRN001-20261210</strong>
            <div className="receipt-amount"><small>PAYMENT TOTAL</small><strong>0.430000 <small>tUSD8</small></strong></div>
            <div className="split-bar" aria-hidden="true"><i style={{ width: "93%" }} /><i /></div>
            <div className="receipt-row"><span><i className="legend net" /> Supplier net</span><span className="mono">0.400000</span></div>
            <div className="receipt-row"><span><i className="legend vat" /> VAT reserved</span><span className="mono">0.030000</span></div>
          </div>
          <div className="receipt-foot"><span>MOCK FX ₦1,500 / tUSD8</span><span>EXAMPLE</span></div>
        </aside>
      </section>
      <section className="metrics" aria-label="Settlement counters">
        <div><span>Invoices registered</span><strong>{totals?.registered ?? "—"}</strong></div>
        <div><span>Invoices paid</span><strong>{totals?.paid ?? "—"}</strong></div>
        <div><span>VAT remitted to MOCK collection</span><strong>{totals ? units(totals.remitted) : "—"} <small>tUSD8</small></strong></div>
      </section>
      <section className="story band">
        <div><span className="eyebrow">FICTIONAL DEMO</span><h2>Bisi needs a receipt she can trace.</h2></div>
        <div>
          <p>Bisi Adeleke sells printed juice pouches from her business in Ikeja. When Lekki Fresh Juice says “transfer sent,” Bisi has to match the payment to the invoice herself. VAT sits beside the cash she needs to buy supplies. PayByIRN ties the receipt to her cleared invoice and reserves the VAT as payment arrives.</p>
          {network.hasExplorer && network.settlement && <a className="text-link" href={addressUrl(network.settlement)}>View the settlement contract ↗</a>}
        </div>
      </section>
    </main>
  );
}
