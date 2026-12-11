# PayByIRN

Pay Nigerian e-invoices by IRN in tUSD8, reserve VAT atomically on Aevum, and write the settlement hash back to **MOCK NRS MBS**.

**Testnet only. Not tax advice.** PayByIRN uses a fictional supplier and a MOCK NRS adapter. It makes no NRS sandbox or production calls.

## Try it in 2 minutes

The public demo opens without an install, wallet connection or login. [Open the live demo](https://paybyirn.vercel.app/demo)

1. Choose **Small** and select **Issue invoice**. The app shows the IRN, MOCK QR and Aevum registration receipt.
2. Select **Pay invoice**. The contract settles **0.430000 tUSD8** and shows **0.400000 tUSD8** received by the supplier and **0.030000 tUSD8** reserved for VAT.
3. Open **Invoice proof**. Compare the MOCK `PAID` reference with the payment hash on Aevum.
4. Open **Try to break it** to see the rejection cases. The table below links to the mined examples.

## Supplier user story

As a Nigerian packaging supplier issuing an NRS e-invoice, I want the buyer's receipt tied to the invoice reference number so I can reconcile the payment and keep VAT separate from operating cash.

The demo follows Bisi, a fictional Ikeja packaging supplier who sells printed juice pouches to a fictional buyer. The buyer's accounts-payable key signs an order against Bisi's cleared IRN. The public demo moved testnet tUSD8 to the supplier's wallet, reserved VAT on-chain in the same transaction, and attached the payment hash to the MOCK invoice record. [Verified invoice proof](https://paybyirn.vercel.app/invoice/BIRN0D36EC445302AFFF-PBIRN001-20261211)

PayByIRN starts from the invoice reference number in Nigeria Revenue Service's Merchant-Buyer Solution. Section 6.2(3) of NRS Circular 2026/21 says that when virtual assets pay for taxable goods or services, “VAT shall apply to the underlying supply in the same manner as if payment had been made in fiat currency.” PayByIRN uses an atomic split as a product design choice. Its events provide payment audit evidence. Statutory invoicing, VAT returns and remittance are outside the demo. [NRS MBS](https://einvoice.nrs.gov.ng/) · [Circular 2026/21 §6.2](https://nrs.gov.ng/uploads/Guidelines_on_taxation_of_Virtual_Assets_31_7_26_7cd2ef8dab.pdf#page=5)

The NRS and EMTECH work on virtual-asset tax collection is a separate, VASP-facing initiative. A proposed route to market for PayByIRN is an Access Point Provider plug-in with a fee per cleared and paid invoice. [EMTECH assessment API](https://developer.emtech.com/products/tax-collection-gateway/api-reference/assessments) · [Currency Research on Nigeria's VASP sandbox](https://cbpn.currencyresearch.com/blog/2026/09/25/how-emtechs-digital-regulatory-platform-is-powering-nigerias-vasp-sandbox-track)

## Live Aevum evidence

The public Vercel deployment issued and settled `BIRN0D36EC445302AFFF-PBIRN001-20261211` on Aevum testnet **44005**. The receipt logs show the supplier received **0.400000 tUSD8**, the contract kept **0.030000 tUSD8** as VAT, and MOCK NRS returned `PAID` with the payment hash. [Contract](https://explorer-test.qday.info/address/0x54600fEa35ED66F2AdD360eCECd4eB65FffeB676) · [Registration receipt](https://explorer-test.qday.info/tx/0xb953d73a2faf20092c0e955517301cde0bf754e6e36d84dbc0cb462edce47fc0) · [Live payment receipt](https://explorer-test.qday.info/tx/0xd777275abdb9714612d59ff56da08d62116ce115a86becbfe8c5cf08a5c5fdfd)

| Rejection case | Result | Aevum receipt |
|---|---|---|
| Edit net and VAT after clearance | Reverted. Terms no longer match the clearance signature. | [Receipt](https://explorer-test.qday.info/tx/0x84c5a639c061dc533e6a078f8c60f5c6de5f63da4da6b21f691837de69b391f1) |
| Submit a disallowed VAT rate | Reverted. The rate is outside the authority allowlist. | [Receipt](https://explorer-test.qday.info/tx/0x62d2d0d966748ac8aba9f63f50c83ac2b509a0a9d2a6ffb20b72a21bc429b713) |
| Pay an already settled IRN | Reverted. The invoice has no remaining balance. | [Receipt](https://explorer-test.qday.info/tx/0x4d212b1fd1f933408e988cc8945600fb5ecf9540b290dbcd5bfb9350bc638dda) |
| Pay above the AP key cap | Reverted. The order exceeds the key’s per-invoice limit. | [Receipt](https://explorer-test.qday.info/tx/0x6b252ba56323c61edc14b7e07d06fc2d0a651fc719992d2b693ef3aa93741532) |
| Pay after AP key revocation | Reverted. The key’s grant is inactive. | [Receipt](https://explorer-test.qday.info/tx/0xdc2b24ce35bd59b218e615b5eb3c97288c7eabc0495a766233ce77ec578167ac) |

The five fixed cases ran against the deployed contract on Aevum. The full explorer-linked run log includes gas measurements, block numbers and timing. [Measured proof](docs/PROOF.md)

## What is real and what is MOCK

| Component | Evidence and boundary |
|---|---|
| Aevum, tUSD8 and settlement | Public chain ID 44005, HTTPS RPC, six-decimal tUSD8, Shanghai-compatible Solidity. Measured runs are labeled by chain in [PROOF.md](docs/PROOF.md). [Aevum Starter Kit](https://github.com/qday-io/aevum-starter-kit) |
| IRN and schema | The documented format is `InvoiceNumber-ServiceID-YYYYMMDD`, with an eight-character Service ID and an 80-character ceiling. The [MOCK JSON fixture](docs/sample-invoice.json) is a one-line NGN example based on MBS field names. It uses code `381` as supplied in the brief and shown in the MBS example. Provider code lists disagree on the meaning of `381`, so the official code mapping and complete sandbox conformance remain unverified. [MBS schema](https://einvoice.nrs.gov.ng/docs/system-integrator/invoice-schema) · [NIBSS invoice types](https://docs-ninvoicex.nibss-plc.com.ng/api-reference/resources/get-invoice-types) · [NIBSS test data](https://docs-ninvoicex.nibss-plc.com.ng/guides/test-data) |
| Taxpayer, identifiers and wallet binding | **MOCK.** Fictional TINs, `PBIRN001`, Business ID, and seller/treasury wallets. The wallet binding is in the prototype clearance attestation. An onboarded taxpayer would need portal-issued credentials and a supported access point. [NIBSS test data](https://docs-ninvoicex.nibss-plc.com.ng/guides/test-data) |
| Clearance and QR | **MOCK.** The EIP-712 attestor stands in for clearance. The QR carries a payload encrypted to a local RSA-2048 key. Only the MOCK verifier can decrypt it. The app adds a proof over the ciphertext before decrypting. This keeps the verifier limited to QR payloads it issued. The contract trusts an attestor for cleared terms. [MBS QR documentation](https://einvoice.nrs.gov.ng/docs/system-integrator/qr-code) |
| Payment status | **MOCK write-back.** The documented flow supports repeated `PARTIAL` updates with `amount`, then `PAID` with `amount` omitted. The chain-derived `reference` is a transaction hash. We follow MBS's `PATCH /api/v1/invoice/update/{IRN}` under our `/mock-nrs` prefix. Vendor wrappers may expose `PATCH /v1/invoices/{irn}/payment-status`. [MBS changelog](https://einvoice.nrs.gov.ng/changelog) · [Yona wrapper](https://useyona.com/docs/nrs-e-invoicing) |
| VAT quote, report and collection | **MOCK.** The example assumes an NGN invoice with payment terms quoted at a fixed ₦1,500 per tUSD8. The report endpoint's payload shape is unverified. The remittance destination is a testnet wallet standing in for a collector. [MBS changelog](https://einvoice.nrs.gov.ng/changelog) · [GoRoute e-invoicing overview](https://goroute.ai/blog/nigeria-e-invoicing-mandate-2026/) |

## How it works

```mermaid
flowchart LR
    S["Bisi solo supplier"] -->|Invoice JSON| M["MOCK NRS MBS"]
    M -->|IRN and EIP-712 clearance| R["Relayer"]
    K["Lekki AP key"] -->|EIP-712 PayOrder| R
    R --> C["InvoiceSettlement on Aevum"]
    C -->|tUSD8 net| S
    C -->|tUSD8 VAT| V["VAT account"]
    V -->|Remit| A["MOCK collection wallet"]
    C -->|InvoicePaid event| B["Access-point bridge"]
    B -->|PARTIAL or PAID + tx hash| M
```

```mermaid
sequenceDiagram
    actor S as Bisi
    participant N as MOCK NRS
    participant R as Relayer and bridge
    actor K as Lekki AP key
    participant C as InvoiceSettlement
    S->>N: Validate and sign NGN invoice
    N-->>S: IRN, encrypted MOCK QR and signed terms
    S->>R: Submit the cleared terms
    R->>C: registerInvoice
    C-->>R: InvoiceRegistered and PENDING
    K->>R: Sign PayOrder for the IRN
    R->>C: payWithOrder
    C-->>R: InvoicePaid, split and status
    R->>N: Apply MOCK PATCH write-back using transaction hash
```

## Judging rubric

| Criterion | Demo and evidence |
|---|---|
| UX and presentation | Public, wallet-free demo with receipt links, a status bar and plain-language errors. [Open the demo](https://paybyirn.vercel.app/demo) |
| Demo | Hosted registration, tUSD8 settlement, matching MOCK write-back and five mined reverts. [Live payment](https://explorer-test.qday.info/tx/0xd777275abdb9714612d59ff56da08d62116ce115a86becbfe8c5cf08a5c5fdfd) · [Measured receipts](docs/PROOF.md) |
| Documentation | [Architecture](docs/ARCHITECTURE.md), [sample invoice](docs/sample-invoice.json), [demo script](docs/DEMO.md) and [submission pack](docs/SUBMISSION.md). |
| Innovation | [Signed IRN binding and atomic VAT reservation](contracts/src/InvoiceSettlement.sol) plus [receipt-backed status write-back](web/src/lib/server/bridge.ts). |
| Technical and platform use | [Real-tUSD8 fork tests](contracts/test/fork/AevumFork.t.sol), Solidity 0.8.24, Shanghai scan, chunked log reads, scoped AP orders and a demo EOA treasury. |
| Real-world utility | IRN-level payment reconciliation and an on-chain VAT reserve for Nigerian B2B suppliers. The demo uses fictional companies. [Supplier story](#supplier-user-story) |
| Safety and trust | [Cap, expiry, replay, revocation and remittance tests](contracts/test/InvoiceSettlement.t.sol) and [fuzz/invariant suite](contracts/test/Properties.t.sol). |

## Contract and safety model

| Call | Events | Main checks |
|---|---|---|
| `registerInvoice` | `InvoiceRegistered` | Unique IRN, valid format, allowed rate, matching rounded VAT, signed buyer, seller, amounts and dates. |
| `payWithOrder` | `InvoicePaid` | Buyer, balance remaining, signed amount and credit choice, expiry, buyer-scoped nonce, and a scoped key grant when the buyer did not sign. |
| `grantKey` and `revokeKey` | `KeyGranted`, `KeyRevoked` | Buyer-owned grant, per-invoice cap across instalments, UTC daily cap, maximum 30-day expiry. |
| `rejectInvoice` | `InvoiceRejected` | Buyer authorization and unpaid invoice. |
| `remitVat` | `VatRemitted` | Anyone can initiate. The configured collection wallet is the only destination. |
| `setVatRate` and `rotateClearanceSigner` | `VatRateSet`, `ClearanceSignerRotated` | Restricted to the configured tax-authority role. |

Money amounts use base units, with one tUSD8 equal to 1,000,000 units. Registration rounds VAT half up. Each instalment books the change in cumulative proportional VAT. This guarantees the exact cleared totals at completion and keeps even micro-instalments payable. The contract can offset the VAT leg against credit held for the buyer. The local suite checks vault conservation, invoice bounds, final net and VAT, daily limits, revoked keys and fixed destinations. Direct token transfers into the contract can create an uncredited surplus.

| Threat | Control and residual exposure |
|---|---|
| Stolen AP key | Invoice spend, UTC daily spend, expiry and revocation bound its use. It may still sign for outstanding invoices of its buyer within the active grant. Regranting the same key retains spend history and can reactivate unused signatures until their signed deadline. Rotate a compromised key. |
| Relayer changes instructions | Buyer, invoice, amount, credit flag, expiry, nonce, chain and verifying contract are signed. The registered supplier fixes the payout address. |
| Rogue clearance signer | The signer is a trusted attestor. It can authorize false terms subject to contract checks. Rotation stops new signatures from the old signer. Already registered invoices remain in the ledger. |
| Edited invoice or duplicate payment | Signed terms are checked after VAT validation. Reuse of a buyer nonce fails. Paid invoices accept no further payments. |
| Shared demo misuse | Public actions use fixed fixtures, bounded token allowances and limited gas wallets. Optional Upstash coordinates write rate limits and the signer lock across instances. The in-memory fallback resets on cold start and is per instance. |
| Unsolicited remittance | Any caller can trigger remittance of reserved VAT to the fixed MOCK collection wallet. Early remittance reduces the credit available for later purchases. |

## Tests and reproduction

**97 automated tests passed.** Foundry ran 51 local unit, fuzz and invariant tests plus 6 against an Aevum fork. Vitest ran 40 tests. The Shanghai bytecode scan also passed. [Test breakdown and measurements](docs/PROOF.md)

Node 22.18+ or 24 LTS, pnpm 10.8.1, and Foundry. Use OpenSSL with PKCS#1 v1.5 implicit rejection for the MOCK QR verifier. Current Node 24 LTS is the tested runtime.

```bash
git clone --recurse-submodules https://github.com/Mzee04/paybyirn.git
cd paybyirn
make install
make check       # local Foundry tests, Vitest, Shanghai bytecode check and Next.js build
make test-fork   # live Aevum fork tests
```

### Local Shanghai environment

In one terminal run `make anvil`. From the repo root in a second terminal run the following. The wallet file and generated `web/.env.local` are ignored and created with owner-only permissions.

```bash
node scripts/new-wallets.ts .env.wallets
node --env-file=.env.wallets scripts/setup-demo.ts local
pnpm --filter web dev --hostname 127.0.0.1 --port 3018
```

Open [the local demo](http://127.0.0.1:3018/demo). To collect the measured local receipts:

```bash
PROOF_NETWORK=local node --env-file=web/.env.local scripts/e2e.ts
```

### Aevum testnet deployment

Generate a **fresh**, separate wallet file. Claim the Discord faucet once for the treasury address printed by `new-wallets.ts`. The official Starter Kit describes a one-claim Discord allocation of 1 tQDAY and 5 tUSD8. The tUSD8 web faucet displayed a mainnet holdings requirement for the recipient on 10 Dec 2026. [QDay web faucet](https://faucet.qday.info/en?token=tusd8) The seed script deploys with legacy transactions, funds the relayer and recycling wallets with small gas balances, adds a limited allowance, and grants the demo AP key. [Official faucet instructions](https://github.com/qday-io/aevum-starter-kit#get-test-tokens)

```bash
node scripts/new-wallets.ts .env.aevum-wallets
node --env-file=.env.aevum-wallets scripts/setup-demo.ts aevum
pnpm --filter web dev --hostname 127.0.0.1 --port 3018
PROOF_NETWORK=aevum node --env-file=web/.env.local scripts/e2e.ts > docs/PROOF.md
```

If Foundry's RPC simulation stalls before broadcast, compile with `forge build` in `contracts/`. Then use the direct broadcast script with the same bytecode and a separate public deployment env file.

```bash
node --env-file=.env.aevum-wallets scripts/broadcast-aevum.ts .env.aevum-deploy
node --env-file=.env.aevum-wallets --env-file=.env.aevum-deploy scripts/setup-demo.ts aevum
```

The broadcast script journals the deterministic transaction hash before sending. If the provider times out, check that hash for a receipt before signing a new transaction. Aevum writes use an explicit 1.2 gwei legacy fee observed in a confirmed transfer and sign with the latest confirmed nonce under the demo write lock.

Record the deployed source commit with `git rev-parse HEAD`. The script prints the deployment hash and block. Attempt contract verification with `forge verify-contract ADDRESS src/InvoiceSettlement.sol:InvoiceSettlement --chain-id 44005 --verifier blockscout --verifier-url https://explorer-test.qday.info/api/` from `contracts/` plus the constructor arguments from your deployment. Publish the source commit and constructor details if verification is unavailable.

Deploy the monorepo to Vercel with **Root Directory** `web`, Node 24 and `NEXT_PUBLIC_NETWORKS=aevum`. Add the private keys and shared secrets as Sensitive. Keep `TRUSTED_IP_HEADER=x-vercel-forwarded-for`. The app immediately processes the mined payment event and replays receipts on read. [Vercel Cron usage limits](https://vercel.com/docs/cron-jobs/usage-and-pricing) describe the schedule available for each plan. The included daily jobs sync and recycle. On a plan with per-minute scheduling, set the bridge job to `* * * * *`.

| Variable | Role |
|---|---|
| `NEXT_PUBLIC_NETWORKS` | `aevum` on hosted deployments. `local` selects Shanghai Anvil. The CLI verifier also recognizes the isolated starter-kit `fork` chain. |
| `NEXT_PUBLIC_SETTLEMENT_AEVUM`, `NEXT_PUBLIC_DEPLOY_BLOCK_AEVUM` | Aevum address and first block of the enrollment index. |
| `NEXT_PUBLIC_SETTLEMENT_LOCAL`, `NEXT_PUBLIC_DEPLOY_BLOCK_LOCAL` | Local address and first block. `_FORK` counterparts accept a manually provisioned local fork. |
| `RELAYER_PRIVATE_KEY`, `TREASURY_OWNER_PRIVATE_KEY` | Testnet-only relayer, and EOA that approves tUSD8 and sets grants. |
| `CLEARANCE_SIGNER_PRIVATE_KEY`, `AP_PRIVATE_KEY` | MOCK attestor and limited payment-order signer. They use signatures and need no funds. |
| `SUPPLIER_PRIVATE_KEY`, `COLLECTION_PRIVATE_KEY` | Testnet-only recycling wallet secrets. |
| `TREASURY_OWNER_ADDRESS`, `RELAYER_ADDRESS`, `CLEARANCE_SIGNER_ADDRESS`, `AP_ADDRESS`, `SUPPLIER_ADDRESS`, `COLLECTION_ADDRESS` | Public addresses. Deploy script verifies key/address pairs. |
| `TAX_AUTHORITY_ADDRESS`, `TAX_AUTHORITY_PRIVATE_KEY` | Contract role setup. Keep the key offline from the web deployment. |
| `MOCK_NRS_RSA_PRIVATE_KEY`, `CRON_SECRET` | MOCK QR private key and administrator bearer secret. |
| `TRUSTED_IP_HEADER` | IP header set by the hosting platform. |
| `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN` | Optional shared limiter and wallet serialization. |
| `BUNDLER_URL` | Optional reachability probe, defaults to QDay. The P0 payment path uses EOA transactions. |
| `BASE_URL`, `PROOF_NETWORK`, `WEB_ENV_FILE` | Test URL, chain to verify, and deployment env output path. |

The faucet budget supports micro-invoices. `POST /api/admin/recycle` remits the outstanding fictional supplier VAT and sweeps supplier and MOCK collection tokens back to the shared treasury. It requires a bearer secret. Using the same secret with `GET` lets Vercel Cron call the route. Regrant the AP key after a revocation demo.

## How PayByIRN uses Aevum and tUSD8

Aevum testnet chain **44005** is the settlement and event ledger. The contract debits six-decimal tUSD8 through an ERC-20 allowance, sends the net to the signed supplier address, and books VAT in its own tUSD8 balance. EIP-712 clearance and payment orders bind signatures to chain 44005 and this settlement contract. The relayer uses HTTPS polling, legacy broadcasts and log queries in 1,000-block windows. [Measured proof](docs/PROOF.md) The app reuses the kit's chain config and `getLogsChunked`. The kit's EIP-3009 helpers and tUSD8 EIP-712 version `2` remain available in `packages/aevum`. P0 uses token approval and signed application orders. Kernel v3.1 and EntryPoint v0.7 are later treasury work. The P0 fork checks bytecode at the referenced addresses. It does not submit UserOperations. [Aevum Starter Kit](https://github.com/qday-io/aevum-starter-kit)

| Network item | Address |
|---|---|
| tUSD8 on Aevum | [0x456569838f1d43009A91ebA4263147Afd7233483](https://explorer-test.qday.info/address/0x456569838f1d43009A91ebA4263147Afd7233483) |
| EntryPoint v0.7 | [0x0000000071727De22E5E9d8BAf0edAc6f37da032](https://explorer-test.qday.info/address/0x0000000071727De22E5E9d8BAf0edAc6f37da032) |
| Third-party Kernel v3.1 factory | [0xaac5D4240AF87249B3f71BC8E4A2cae074A3E419](https://explorer-test.qday.info/address/0xaac5D4240AF87249B3f71BC8E4A2cae074A3E419) |
| PayByIRN settlement | [`0x54600fEa35ED66F2AdD360eCECd4eB65FffeB676`](https://explorer-test.qday.info/address/0x54600fEa35ED66F2AdD360eCECd4eB65FffeB676) |

## Prior art

Nearby projects include Aevum PayeeShield's VAT vault leg, AevumPay's QStream payroll split, Credenco and mintBlue's Dutch Tax Splitter pilot, Kosha, StableCompliance and Celo TaxPot. PayByIRN centers the Nigerian IRN and its receipt-backed `PARTIAL`/`PAID` loop. Clerk, Pocket Rails and Quartermaster provide examples of deeper Kernel and UserOperation use. The list is illustrative. [PayeeShield](https://github.com/LHorTL/aevum-payeeshield) · [AevumPay](https://github.com/mja2001/aevumpay) · [Tax Splitter](https://www.credenco.com/case/tax-splitter) · [TaxPot](https://github.com/lahdlahd/taxpot)

## Known limits and roadmap

- Plan a real sandbox integration through an authorized NRS Access Point Provider. Verify the JSON schema, wallet identity binding, VAT post-payment payload shape and evolving rollout requirements before onboarding taxpayers.
- The model covers standard and zero-rated on-chain arithmetic. The MOCK UI issues standard-rated B2B samples. WHT, stamp duty, income tax, KYC, real FX, a naira on-ramp and mainnet are out of scope. The ministry identified a payment-stablecoin WHT exemption effective 1 January 2027. Eligibility and its practical application remain unconfirmed for PayByIRN. [Ministry economic update, November 2026 regulations](https://www.finance.gov.ng/Nigeria%20Economic%20Update_HMFCME_7%20Dec%202026.pdf#page=40)
- Add the Kernel grant/revoke workflow, a two-hop VAT-credit demonstration, and an instalment button after real P0 verification. QDay paymaster, x402 and ERC-8004 endpoints and tUSD8 ERC-1271 authorization were unverified for this build.
- The on-chain index replays from deployment after a restart and rereads the most recent blocks incrementally. A long-running deployment would benefit from a durable checkpoint. Signed MOCK invoices pending registration live in memory. PKCS#1 decryption depends on the hosting runtime's OpenSSL support.

Based on Aevum Starter Kit (MIT, PQA Labs). See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).
