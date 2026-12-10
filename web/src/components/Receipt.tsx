import type { ReactNode } from "react";
import { formatUnits } from "viem";

export function units(value: string | bigint) {
  const [whole, decimals = ""] = formatUnits(BigInt(value), 6).split(".");
  return whole + "." + decimals.padEnd(6, "0");
}

export interface Tx {
  hash: string;
  explorer?: string;
  gasUsed?: string;
}

export function TxLink({ tx, label }: { tx: Tx; label?: string }) {
  const content = label ?? tx.hash.slice(0, 10) + "…" + tx.hash.slice(-6);
  return tx.explorer
    ? <a className="tx-link" target="_blank" rel="noreferrer" href={tx.explorer} title={tx.hash}>{content} ↗</a>
    : <span className="tx-link" title={tx.hash}>{content}</span>;
}

export function State({ status, children }: { status?: string; children?: ReactNode }) {
  return <span className={"state " + (status?.toLowerCase() ?? "")}><i aria-hidden="true" />{children || status}</span>;
}

export function Split({ net, vat, suffix = "tUSD8" }: { net: string | bigint; vat: string | bigint; suffix?: string }) {
  const a = BigInt(net);
  const b = BigInt(vat);
  const percent = a + b === 0n ? 0 : Number(a * 10_000n / (a + b)) / 100;
  return (
    <div className="split">
      <div className="split-bar" aria-hidden="true"><i style={{ width: percent + "%" }} /><i /></div>
      <div className="split-values">
        <div><span><i /> Supplier net</span><strong>{units(net)} <small>{suffix}</small></strong></div>
        <div><span><i /> VAT reserved</span><strong>{units(vat)} <small>{suffix}</small></strong></div>
      </div>
    </div>
  );
}
