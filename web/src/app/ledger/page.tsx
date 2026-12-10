"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/browser-api";
import { State, TxLink, units, type Tx } from "@/components/Receipt";

type Ledger = {
  registered: number; paid: number; remitted: string; vat: string; seller: string; collection: string;
  recent: Array<Tx & { label: string; amount?: string; block: string; irn?: string }>;
};
type Treasury = {
  buyer: string; key: string; grant: { dailyCap: string; perInvoiceCap: string }; spent: string; status: string;
};

export default function LedgerPage() {
  const [ledger, setLedger] = useState<Ledger>();
  const [key, setKey] = useState<Treasury>();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Tx>();
  const [error, setError] = useState("");
  const load = async () => {
    const [values, treasury] = await Promise.all([api<Ledger>("/api/ledger"), api<Treasury>("/api/treasury")]);
    setLedger(values);
    setKey(treasury);
  };
  const failed = (cause: unknown) => setError(cause instanceof Error ? cause.message : "Could not read the testnet ledger.");
  useEffect(() => { void load().catch(failed); }, []);
  const remit = async () => {
    setBusy(true); setError("");
    try {
      setResult(await api<Tx>("/api/vat/remit", {}));
      await load();
    } catch (cause) { failed(cause); }
    finally { setBusy(false); }
  };

  return (
    <main className="shell inner">
      <div className="page-heading"><Link className="breadcrumb" href="/demo">← Demo</Link><h1>VAT ledger</h1><p>Reserved VAT, remittances to the MOCK collection wallet, and recent transactions.</p></div>
      {error && <p className="banner failure" role="alert">{error}</p>}
      <div className="proof-grid">
        <section className="panel padded">
          <div className="field-label">VAT ACCOUNT · FICTIONAL TAXPAYER</div>
          <h2>Bisi Print &amp; Pack Ltd</h2>
          <div className="balance">{ledger ? units(ledger.vat) : "—"} <small>tUSD8</small></div>
          <p className="muted">Reserved on-chain</p>
          {ledger && <div className="fine">
            <div className="data-row wrap"><span>Supplier</span><code className="long">{ledger.seller}</code></div>
            <div className="data-row wrap"><span>MOCK collection</span><code className="long">{ledger.collection}</code></div>
            <div className="data-row wrap"><span>Total remitted</span><strong>{units(ledger.remitted)} tUSD8</strong></div>
          </div>}
          <div className="actions wrap">
            <button className="button primary" disabled={busy || !ledger || ledger.vat === "0"} onClick={remit}>{busy ? "Remitting…" : "Remit VAT to MOCK NRS"}</button>
            {result && <TxLink tx={result} label="Remittance receipt" />}
          </div>
        </section>
        <section className="panel padded">
          <div className="between wrap"><h2>Accounts payable key</h2>{key && <State status={key.status} />}</div>
          {key && <>
            <p className="mono fine long">{key.key}</p>
            <div className="data-row"><span>Per invoice</span><strong>{units(key.grant.perInvoiceCap)} tUSD8</strong></div>
            <div className="data-row"><span>Daily cap</span><strong>{units(key.grant.dailyCap)} tUSD8</strong></div>
            <div className="data-row"><span>Spent today</span><strong>{units(key.spent)} tUSD8</strong></div>
          </>}
          <Link className="text-link" href="/demo#step-4">Manage key ↗</Link>
        </section>
      </div>
      <section className="panel padded spacing-top">
        <h2>Recent activity</h2>
        {ledger?.recent.length ? ledger.recent.map(item => <div className="data-row wrap" key={item.hash}>
          <div><strong>{item.label}</strong>{item.irn && <Link className="fine mono activity-link" href={"/invoice/" + item.irn}>{item.irn}</Link>}</div>
          {item.amount && <span>{units(item.amount)} tUSD8</span>}
          <TxLink tx={item} />
        </div>) : <p className="muted">Chain activity appears after the first registration.</p>}
      </section>
    </main>
  );
}
