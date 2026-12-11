# PayByIRN demo runbook

Use the environment and transaction links in [PROOF.md](PROOF.md). A local run can rehearse the flow. Only chain 44005 receipts count as Aevum proof.

## 90-second demo script

- **0:00–0:20** “An Ikeja supplier needs to reconcile a buyer’s payment to the e-invoice and keep VAT separate. In PayByIRN, the invoice reference number is the payment key.” [Open the public demo](https://paybyirn.vercel.app/demo)
- **0:20–0:45** Choose **Small**, click **Issue invoice**, and show the IRN, MOCK QR and registration receipt. “The clearance is MOCK NRS. The registration is on Aevum testnet.”
- **0:45–1:10** Click **Pay invoice**. Point to the **0.400000 tUSD8** supplier payout and **0.030000 tUSD8** VAT reserve. Open the payment receipt and match its hash to MOCK NRS `PAID`. [Verified hosted invoice](https://paybyirn.vercel.app/invoice/BIRN0D36EC445302AFFF-PBIRN001-20261211)
- **1:10–1:30** Show the reverted edited-invoice receipt. “The clearance binds the original terms, and the buyer’s scoped key is capped and revocable.” [On-chain rejection](https://explorer-test.qday.info/tx/0x84c5a639c061dc533e6a078f8c60f5c6de5f63da4da6b21f691837de69b391f1)

## Two-minute judge walkthrough

| Time | Action | On screen |
|---|---|---|
| 0:00 | Open the [public demo](https://paybyirn.vercel.app/demo). | No wallet prompt. MOCK NRS and Aevum appear in the app. |
| 0:15 | Select the Small preset and issue Bisi's invoice. Expand the MOCK QR. | A unique IRN, clearance and registration receipt. |
| 0:40 | Pay from Lekki's AP key. Open the invoice proof. | 0.400000 tUSD8 supplier net, 0.030000 tUSD8 reserved VAT, the payment receipt, and MOCK PAID with the same reference. |
| 1:10 | Run **Edit the invoice after clearance** and open the failed receipt. | The signed terms no longer match. |
| 1:35 | Revoke the AP key and run the revoked-key test. | A revoke receipt and a second receipt showing the rejected payment. |

## Unlisted video script, under three minutes

- **0:00–0:25** “Bisi runs a fictional packaging business in Ikeja. Lekki says transfer sent. Bisi needs to know which invoice it settled and how much VAT to reserve. In PayByIRN the cleared invoice reference is the payment key.”
- **0:25–0:55** Issue the Small invoice and show the IRN, QR and registration receipt. “The NRS clearance, QR and tax identities here are MOCK. The registration you see is on Aevum testnet.”
- **0:55–1:25** Click Pay and compare the receipt with MOCK NRS. “Bisi receives 0.400000 tUSD8. The contract reserves 0.030000 tUSD8 for VAT. The same transaction hash appears on the invoice's PAID update.”
- **1:25–1:55** Run the edited clearance fixture. Open the failure. “The same signed clearance cannot authorize different totals.”
- **1:55–2:25** Revoke the AP key. Run the fresh revoked-key payment and show the revert. “Lekki controls the grant, the cap and expiry. Revocation takes effect on-chain.”
- **2:25–2:50** Show the VAT ledger and the MOCK collection destination. State only measured results from the appropriate section of [PROOF.md](PROOF.md). End with the proposed access-point partnership.

Prepare an unlisted upload only after the live chain run. If rehearsing locally, describe it as a local Shanghai rehearsal and keep its receipts visibly labeled.

## Four-minute Demo Day cue sheet

- **0:00** Bisi's reconciliation and VAT problem.
- **0:30** IRN, signed clearance, payment, receipt-backed MOCK write-back.
- **1:15** Live issue and pay. Show the split and the explorer.
- **2:00** Edit after clearance and show the revert.
- **2:30** Revoke the AP key. Submit the revoked-key fixture.
- **3:15** Show the VAT ledger and remit to the MOCK address. Include a UserOperation or two-hop example only if verified and recorded.
- **3:45** Name the MOCK boundary and the roadmap to an authorized APP relationship.

The live call is listed for Tuesday 15 December at 7:00 AM WAT. Keep a pre-run invoice proof tab and a fallback recording. [QDay challenge FAQ](https://qday.io/builder-challenge)
