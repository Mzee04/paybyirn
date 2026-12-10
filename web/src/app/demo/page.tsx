"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/browser-api";
import { Split, State, TxLink, units, type Tx } from "@/components/Receipt";

interface Issued extends Tx {
  irn: string;
  invoice: object;
  qr: { image: string };
  terms: { net: string; vat: string };
}
interface Payment extends Tx {
  status: string;
  split: { netPart: string; vatPart: string };
  update: { payment_status: string; reference: string } | null;
}
interface Treasury {
  grant: { expiry: string; perInvoiceCap: string; dailyCap: string };
  spent: string;
  status: string;
  key: string;
}
interface BreakResult extends Tx { code: string; reason: string; setup?: Tx[] }

const cases = [
  { id: "tamper", name: "Edit the invoice after clearance", detail: "Reuse the MOCK clearance for different totals." },
  { id: "rate", name: "Submit a 10% VAT rate", detail: "Register a rate the contract has never allowed." },
  { id: "double-pay", name: "Pay the same invoice twice", detail: "Try a second payment after settlement." },
  { id: "over-cap", name: "Pay above the AP key cap", detail: "Try a roughly 1.50 tUSD8 invoice with a 1.00 cap." },
  { id: "revoked", name: "Pay with a revoked key", detail: "Use a fresh order after the owner revokes the key." },
];

function Step({ number, title, description, children }: { number: number; title: string; description: string; children: ReactNode }) {
  return (
    <section className="step panel" id={"step-" + number}>
      <div className="step-head"><span className="step-number">{number}</span><div><h2>{title}</h2><p>{description}</p></div></div>
      <div className="step-content">{children}</div>
    </section>
  );
}

export default function Demo() {
  const [preset, setPreset] = useState("small");
  const [issued, setIssued] = useState<Issued>();
  const [payment, setPayment] = useState<Payment>();
  const [key, setKey] = useState<Treasury>();
  const [keyTx, setKeyTx] = useState<Tx>();
  const [casesRun, setCasesRun] = useState<Record<string, BreakResult>>({});
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [qrOpen, setQrOpen] = useState(false);

  const refreshKey = () => api<Treasury>("/api/treasury").then(setKey).catch(() => {});
  useEffect(() => { void refreshKey(); }, []);

  async function run(label: string, action: () => Promise<string>) {
    if (busy) return;
    setBusy(label);
    setError("");
    setAnnouncement("");
    try { setAnnouncement(await action()); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Try again in a moment."); }
    finally { setBusy(""); }
  }

  const current = payment?.status ?? (issued ? "PENDING" : "Ready");

  return (
    <main className="shell inner">
      <div className="page-heading">
        <Link href="/" className="breadcrumb">← Home</Link>
        <h1>Invoice to receipt</h1>
        <p>Follow a fictional order from Bisi’s workshop to an on-chain payment and a MOCK NRS status update.</p>
      </div>
      <div className="workflow">
        <aside className="workflow-status panel">
          <div className="status-title"><span className="field-label">DEMO STATUS</span><State status={current} /></div>
          {issued && <Link className="active-irn mono" href={"/invoice/" + issued.irn}>{issued.irn} ↗</Link>}
          <nav aria-label="Demo steps" className="workflow-nav">
            {["Issue invoice", "Settle in tUSD8", "Try to break it", "Treasury controls"].map((label, i) => <a key={label} href={"#step-" + (i + 1)}><span>{i + 1}</span>{label}</a>)}
          </nav>
          <p className="muted fine">The demo uses shared test wallets. Each write waits for a mined receipt.</p>
        </aside>
        <div className="steps">
          {busy && <div className="banner busy" role="status"><span aria-hidden="true" className="spinner" />{busy}…</div>}
          {error && <div className="banner failure" role="alert">{error}</div>}
          {announcement && <div className="banner success" role="status">{announcement}</div>}
          <Step number={1} title="Issue Bisi’s invoice" description="Generate an IRN and QR in MOCK NRS, then register the cleared terms.">
            <div className="actions wrap">
              <label className="field">Invoice preset
                <select value={preset} onChange={event => setPreset(event.target.value)} disabled={Boolean(busy)}>
                  <option value="small">Small · 0.430000 tUSD8</option>
                  <option value="over-cap">Over-cap · about 1.50 tUSD8</option>
                </select>
              </label>
              <button className="button primary align-end" disabled={Boolean(busy)} onClick={() => run("Registering the cleared invoice", async () => {
                const result = await api<Issued>("/api/invoice/issue", { preset });
                setIssued(result); setPayment(undefined); setQrOpen(false);
                return "MOCK clearance recorded on-chain.";
              })}>Issue invoice <span aria-hidden="true">→</span></button>
            </div>
            {issued && <div className="result-card">
              <div className="between wrap"><strong className="mono">{issued.irn}</strong><TxLink tx={issued} label="Registration receipt" /></div>
              <p className="fine muted">Clearance and QR are MOCK. The registration is a mined transaction.</p>
              <div className="actions wrap"><button className="button secondary small" aria-expanded={qrOpen} onClick={() => setQrOpen(!qrOpen)}>{qrOpen ? "Hide" : "Show"} MOCK QR</button><Link className="text-link" href={"/invoice/" + issued.irn}>Open invoice proof ↗</Link></div>
              {qrOpen && <img className="qr" src={issued.qr.image} width={204} height={204} alt="Encrypted MOCK NRS QR code" />}
              <details><summary>Invoice JSON · MOCK</summary><pre>{JSON.stringify(issued.invoice, null, 2)}</pre></details>
            </div>}
          </Step>
          <Step number={2} title="Settle in tUSD8" description="Lekki’s AP key signs an order for the cleared amount. The relayer pays for gas.">
            <button className="button primary" disabled={Boolean(busy) || !issued || current === "PAID"} onClick={() => run("Waiting for the settlement receipt", async () => {
              const result = await api<Payment>("/api/pay", { irn: issued?.irn });
              setPayment(result); void refreshKey();
              return result.update ? "Payment mined and MOCK NRS updated." : "Payment mined. The MOCK bridge will retry write-back.";
            })}>Pay invoice <span aria-hidden="true">→</span></button>
            {payment && <div className="result-card">
              <div className="between"><State status={payment.status} /><TxLink tx={payment} label="Payment receipt" /></div>
              <Split net={payment.split.netPart} vat={payment.split.vatPart} />
              <div className="writeback"><div className="field-label">MOCK NRS · STATUS WRITE-BACK</div>
                {payment.update ? <><strong>{payment.update.payment_status}</strong><code>{payment.update.reference}</code></>
                : <p className="fine">Awaiting chain replay. Refresh the invoice proof in a moment.</p>}
              </div>
            </div>}
          </Step>
          <Step number={3} title="Try to break it" description="Send five fixed negative test fixtures using the app’s own demo contract and wallets.">
            <div className="test-list">
              {cases.map(item => {
                const result = casesRun[item.id];
                return <div className="test-row" key={item.id}>
                  <div className="between wrap"><div><strong>{item.name}</strong><span className="fine muted">{item.detail}</span></div>
                    <button className="button secondary small" disabled={Boolean(busy) || (item.id === "double-pay" && current !== "PAID")} onClick={() => run(item.name, async () => {
                      const response = await api<BreakResult>("/api/break", { attack: item.id, irn: issued?.irn });
                      setCasesRun(previous => ({ ...previous, [item.id]: response })); void refreshKey();
                      return "The negative test reverted on-chain.";
                    })}>Run test</button></div>
                  {result && <div className="revert-result"><State status="REVERTED" /><span>{result.reason}</span><TxLink tx={result} label="Failed receipt" /></div>}
                </div>;
              })}
            </div>
          </Step>
          <Step number={4} title="Treasury controls" description="The demo owner grants or revokes the scoped AP key. The limit applies across every instalment of an invoice.">
            {key ? <div className="key-box">
              <div className="between wrap"><span className="mono">{key.key.slice(0, 10)}…{key.key.slice(-6)}</span><State status={key.status} /></div>
              <div className="key-values"><span>Per invoice <strong>{units(key.grant.perInvoiceCap)} tUSD8</strong></span><span>Daily cap <strong>{units(key.grant.dailyCap)} tUSD8</strong></span><span>Spent today <strong>{units(key.spent)} tUSD8</strong></span><span>Expiry (UTC) <strong>{key.grant.expiry === "0" ? "—" : new Date(Number(key.grant.expiry) * 1000).toISOString().slice(0, 16).replace("T", " ")}</strong></span></div>
            </div> : <p className="fine muted">Treasury details appear when the settlement deployment is configured.</p>}
            <div className="actions wrap">
              {["grant", "revoke"].map(action => <button key={action} className={"button " + (action === "grant" ? "primary" : "secondary")} disabled={Boolean(busy)} onClick={() => run(action === "grant" ? "Granting the AP key" : "Revoking the AP key", async () => {
                const result = await api<Treasury & Tx>("/api/treasury/" + action, {});
                setKey(result); setKeyTx(result);
                return action === "grant" ? "The demo key is active." : "The key is revoked. Try the revoked-key test.";
              })}>{action === "grant" ? "Grant key" : "Revoke key"}</button>)}
              {keyTx && <TxLink tx={keyTx} label="Treasury receipt" />}
              {key?.status === "Revoked" && <a className="text-link" href="#step-3">Try a revoked-key payment ↗</a>}
            </div>
          </Step>
        </div>
      </div>
    </main>
  );
}
