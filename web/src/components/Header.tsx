"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { network } from "@/lib/env";

const nav = [
  { href: "/demo", label: "Demo" },
  { href: "/ledger", label: "VAT ledger" },
  { href: "/docs", label: "Docs" },
];

export function Header() {
  const pathname = usePathname();
  return (
    <header className="topbar">
      <div className="shell topbar-inner">
        <Link href="/" className="brand" aria-label="PayByIRN home">
          <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
          <span>PayBy<span className="brand-accent">IRN</span></span>
        </Link>
        <nav className="nav" aria-label="Main">
          {nav.map(item => (
            <Link key={item.href} href={item.href} aria-current={pathname === item.href ? "page" : undefined}>{item.label}</Link>
          ))}
        </nav>
        <span className="network"><span aria-hidden="true" />{network.label}</span>
      </div>
    </header>
  );
}
