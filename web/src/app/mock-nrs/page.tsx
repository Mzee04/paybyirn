import Link from "next/link";

const routes = [
  ["POST", "/invoice/irn/validate", "Check the IRN for the fictional taxpayer."],
  ["POST", "/invoice/validate", "Check the MOCK line item, standard VAT and totals."],
  ["POST", "/invoice/sign", "Sign demo terms with the MOCK attestor. Administrator."],
  ["GET", "/invoice/confirm/{irn}", "Read the MOCK clearance and payment status."],
  ["PATCH", "/invoice/update/{irn}", "Match a write-back to a mined event. Administrator."],
  ["POST", "/vat/postpayment", "Check the MOCK VAT report. Payload shape unverified. Administrator."],
  ["POST", "/qr/verify", "Verify the encrypted QR issued by this MOCK."],
];

export const metadata = { title: "MOCK NRS MBS" };

export default function MockPage() {
  return <main className="shell inner prose">
    <div className="page-heading"><Link href="/docs" className="breadcrumb">← Docs</Link><h1>MOCK NRS MBS</h1><p>A stand-in for documented endpoints, using fictional taxpayers and a testnet-only clearance signer.</p></div>
    <section className="panel padded">
      <h2>MOCK endpoints</h2>
      <p>Base path <code>/mock-nrs/api/v1</code>. Every reply includes the <code>_mock</code> marker.</p>
      <div className="table-scroll"><table><tbody>{routes.map(([verb, path, detail]) =>
        <tr key={path}><th>{verb}</th><td><code>{path}</code></td><td>{detail}</td></tr>
      )}</tbody></table></div>
      <h3>MOCK request examples</h3>
      <pre>{'curl "$BASE/mock-nrs/api/v1/invoice/confirm/$IRN"\n\n' +
        'curl -X POST "$BASE/mock-nrs/api/v1/invoice/validate" \\\n  -H "Content-Type: application/json" --data @docs/sample-invoice.json\n\n' +
        'curl -X PATCH "$BASE/mock-nrs/api/v1/invoice/update/$IRN" \\\n  -H "Authorization: Bearer $CRON_SECRET" -H "Content-Type: application/json" \\\n  --data "{\\"payment_status\\":\\"PAID\\",\\"reference\\":\\"$TX\\"}"'}</pre>
    </section>
  </main>;
}
