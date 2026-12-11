# PayByIRN submission pack

## BUIDL description

PayByIRN turns the Nigerian e-invoice reference number into a stablecoin payment key. In a fictional Ikeja supplier workflow, the treasury pays a cleared invoice in tUSD8. Signed terms bind the payment to the IRN and the supplier. The contract reserves VAT in the same transaction. A MOCK NRS adapter updates the invoice to PARTIAL or PAID with the settlement transaction hash.

The demo walks through clearance, tUSD8 settlement, the VAT ledger, and five controlled on-chain failures. Lekki's scoped accounts-payable key has per-invoice and UTC daily limits, expiry and revocation. The stack is Solidity 0.8.24, Shanghai EVM, OpenZeppelin, Foundry, viem, Next.js, tUSD8 and QDay Aevum testnet configuration. The clearance signer, taxpayer identities, RSA QR, FX, status bridge, VAT report and collection wallet are explicitly MOCK.

## Links and eligibility

| Field | Value |
|---|---|
| Public MIT repository | [Mzee04/paybyirn](https://github.com/Mzee04/paybyirn) |
| Aevum contract and confirmed deployment receipts | [Chain 44005 proof](PROOF.md) |
| Live URL | [PayByIRN production demo](https://paybyirn.vercel.app/demo) |
| Hosted payment | [Confirmed Aevum receipt](https://explorer-test.qday.info/tx/0xd777275abdb9714612d59ff56da08d62116ce115a86becbfe8c5cf08a5c5fdfd) |
| Demo recording | Recording pending. [90-second demo script](DEMO.md#90-second-demo-script) |
| Architecture and scope | [README](../README.md) · [Architecture](ARCHITECTURE.md) |
| BUIDL submission | [DoraHacks Aevum Builder Challenge](https://dorahacks.io/hackathon/qday/detail) |

## Preflight

- [x] The hosted health check reported chain 44005 and the deployed settlement code.
- [x] The public app loaded without authentication and the hosted API issued and settled one 0.430000 tUSD8 invoice.
- [ ] Verify the hosted walkthrough on a phone using mobile data.
- [x] Twelve Aevum demonstration receipts are recorded, plus the independently verified setup and standard relayer receipts. Registration and settlement gas are copied from receipts.
- [x] The deployed contract address, exact source commit, explorer receipts and runtime bytecode hash are recorded in the proof.
- [x] The [public production source snapshot](https://github.com/Mzee04/paybyirn/tree/659a99a20d85fda4c5628a657a14e6c6df9414e3) reproduces the settlement Solidity source and pins. Explorer source verification is pending.
- [x] The GitHub repo is public and MIT licensed. The published history passed the secret scan. Vercel stores the testnet runtime credentials as Sensitive production variables.
- [x] The Aevum demo wallets were funded and the AP key authorized the hosted payment.
- [ ] The unlisted video is under three minutes and uses the measured Aevum results.
- [ ] The participant submits their BUIDL entry. The supplied deadline is Friday 11 December, 9:00 AM WAT. Target 8:00 AM WAT for submission.

The prototype is testnet only. Not tax advice. All NRS screens and endpoint responses are MOCK.
