# PayByIRN submission pack

## BUIDL description

PayByIRN turns the Nigerian e-invoice reference number into a stablecoin payment key. In a fictional Ikeja supplier workflow, the treasury pays a cleared invoice in tUSD8. Signed terms bind the payment to the IRN and the supplier. The contract reserves VAT in the same transaction. A MOCK NRS adapter updates the invoice to PARTIAL or PAID with the settlement transaction hash.

The demo walks through clearance, tUSD8 settlement, the VAT ledger, and five controlled on-chain failures. Lekki's scoped accounts-payable key has per-invoice and UTC daily limits, expiry and revocation. The stack is Solidity 0.8.24, Shanghai EVM, OpenZeppelin, Foundry, viem, Next.js, tUSD8 and QDay Aevum testnet configuration. The clearance signer, taxpayer identities, RSA QR, FX, status bridge, VAT report and collection wallet are explicitly MOCK.

## Links and eligibility

| Field | Value |
|---|---|
| Public MIT repository | [Mzee04/PayByIRN](https://github.com/Mzee04/PayByIRN) |
| Aevum contract and confirmed deployment receipts | [Chain 44005 proof](PROOF.md) |
| Live URL | Pending publication authorization. |
| Demo recording | Pending a live Aevum capture. [Video script](DEMO.md) |
| Architecture and scope | [README](../README.md) · [Architecture](ARCHITECTURE.md) |
| BUIDL submission | [DoraHacks Aevum Builder Challenge](https://dorahacks.io/hackathon/qday/detail) |

## Preflight

- [ ] The hosted deployment reports chain 44005, settlement code and funded gas/token wallets at `/api/health`.
- [ ] The full flow passes on the hosted URL in a wallet-free browser and on a phone using mobile data.
- [x] Twelve Aevum demonstration receipts are recorded, plus the independently verified setup and standard relayer receipts. Registration and settlement gas are copied from receipts.
- [x] The deployed contract address, exact source commit, explorer receipts and runtime bytecode hash are recorded in the proof.
- [ ] Publish a source link for the recorded commit or complete explorer source verification.
- [ ] The repository is public and MIT licensed. The source tree and history contain no private keys. Runtime keys are testnet-only and Sensitive.
- [x] The Aevum demo wallets were reset, the AP key is active and the treasury holds 5.000000 tUSD8.
- [ ] The unlisted video is under three minutes and uses the measured Aevum results.
- [ ] The participant submits their BUIDL entry. The supplied deadline is Friday 11 December, 9:00 AM WAT. Target 8:00 AM WAT for submission.

The prototype is testnet only. Not tax advice. All NRS screens and endpoint responses are MOCK.
