import Link from "next/link";
export default function NotFound() {
  return <main className="shell inner"><h1>Invoice or page unavailable</h1><p>Check the IRN or return to the guided demo.</p><Link className="button primary" href="/demo">Open demo</Link></main>;
}
