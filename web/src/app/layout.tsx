import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Header } from "@/components/Header";
import { repoUrl } from "@/lib/env";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "PayByIRN · Invoice to receipt", template: "%s · PayByIRN" },
  description: "Settle cleared demo invoices in tUSD8 and watch a MOCK NRS payment status update.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Header />
        {children}
        <footer className="footer">
          <div className="shell footer-inner">
            <span><strong>PayByIRN</strong> · Testnet only. Not tax advice. MOCK NRS.</span>
            <div><Link href="/mock-nrs">MOCK NRS API</Link><a href={repoUrl}>Source</a></div>
          </div>
        </footer>
      </body>
    </html>
  );
}
