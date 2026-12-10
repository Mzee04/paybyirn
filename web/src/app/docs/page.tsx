import Link from "next/link";
import { addressUrl, TUSD8_ADDRESS } from "@aevum-kit/aevum";
import { Diagram } from "@/components/Diagram";
import { flow, sequence } from "@/lib/architecture";
import { network, repoUrl } from "@/lib/env";

export const metadata = { title: "Docs" };

export default function Docs() {
  return (
    <main className="shell inner prose">
      <div className="page-heading"><h1>How PayByIRN works</h1><p>The IRN links cleared terms, settlement and the payment reference.</p></div>
      <div className="banner"><strong>MOCK NRS</strong> · The prototype makes zero NRS sandbox or production calls.</div>
      <section className="panel padded spacing-top"><h2>Architecture</h2><Diagram source={flow} label="PayByIRN system architecture" /></section>
      <section className="panel padded spacing-top"><h2>Settlement sequence</h2><Diagram source={sequence} label="Clearance, payment and MOCK write-back sequence" /></section>
      <section className="panel padded spacing-top">
        <h2>What runs where</h2>
        <div className="table-scroll"><table><thead><tr><th>Part</th><th>Implementation</th></tr></thead><tbody>
          <tr><td>Settlement and VAT accounting</td><td>Shanghai-compatible Solidity, tUSD8 and event history on Aevum.</td></tr>
          <tr><td>IRN and status vocabulary</td><td>Public MBS format and PARTIAL or PAID fields in the MOCK adapter.</td></tr>
          <tr><td>Taxpayer, clearance, QR and FX</td><td>MOCK identifiers, EIP-712 attestor, RSA key, and fixed ₦1,500 FX rate.</td></tr>
          <tr><td>Collection and VAT reporting</td><td>MOCK testnet collection wallet and VAT report with unverified payload shape.</td></tr>
        </tbody></table></div>
        <p><Link className="text-link" href="/mock-nrs">MOCK API endpoints ↗</Link></p>
      </section>
      <section className="panel padded spacing-top">
        <h2>Judging criteria</h2>
        <div className="table-scroll"><table><thead><tr><th>Criterion</th><th>Where to see it</th></tr></thead><tbody>
          <tr><td>UX</td><td><Link href="/demo">Guided no-wallet demo</Link></td></tr>
          <tr><td>Demo</td><td><Link href="/demo#step-3">Five on-chain negative tests</Link></td></tr>
          <tr><td>Documentation</td><td><a href={repoUrl + "#readme"}>Build and reproduction guide</a></td></tr>
          <tr><td>Innovation</td><td>IRN-bound settlement and transaction-hash write-back</td></tr>
          <tr><td>Platform use</td><td>tUSD8, legacy transactions, chunked Aevum log reads</td></tr>
          <tr><td>Utility</td><td>Fictional supplier and buyer workflow for Nigerian B2B invoicing</td></tr>
          <tr><td>Safety and trust</td><td><Link href="/demo#step-4">Caps, expiry and immediate key revocation</Link></td></tr>
        </tbody></table></div>
      </section>
      <section className="panel padded spacing-top">
        <h2>Aevum configuration</h2>
        <div className="data-row wrap"><span>Chain</span><strong>{network.chain.id}</strong></div>
        <div className="data-row wrap"><span>tUSD8</span><a className="mono long" href={addressUrl(TUSD8_ADDRESS)}>{TUSD8_ADDRESS} ↗</a></div>
        <div className="data-row wrap"><span>Settlement</span>{network.settlement ? <a className="mono long" href={network.hasExplorer ? addressUrl(network.settlement) : undefined}>{network.settlement}{network.hasExplorer && " ↗"}</a> : <span>Awaiting deployment configuration</span>}</div>
        <p>Public demo wallets are shared. The prototype supports testnet micro-invoices and limits writes. Its VAT ledger provides audit evidence. Statutory tax filing and reporting fall outside the prototype.</p>
      </section>
    </main>
  );
}
