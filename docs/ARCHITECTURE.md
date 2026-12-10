# PayByIRN architecture

The same IRN identifies a signed clearance, a settlement contract record, an invoice proof page, and a MOCK NRS update.

| Layer | Responsibility | Code |
|---|---|---|
| MOCK Access Point | Validate the sample NGN invoice and IRN, sign the cleared terms and generate an encrypted QR | [Domain logic](../packages/nrs/src/index.ts) · [MOCK route](../web/src/app/mock-nrs/api/v1/%5B...action%5D/route.ts) |
| Relayer | Derive the amount from the on-chain invoice. Sign a two-minute AP order and submit only the allowlisted call. | [Demo operations](../web/src/lib/server/demo.ts) · [Rate limits and lock](../web/src/lib/server/rails.ts) |
| Settlement | Match EIP-712 clearance, constrain signed orders, split tUSD8 and book VAT | [InvoiceSettlement.sol](../contracts/src/InvoiceSettlement.sol) |
| Access-point bridge | Verify receipt-backed status writes, replay in block order and deduplicate by transaction hash and log index | [Bridge](../web/src/lib/server/bridge.ts) |
| Public proof | Render transaction history and the reconstructed MOCK confirmation | [Invoice page](../web/src/app/invoice/%5Birn%5D/page.tsx) |

## Payment authorization

`Clearance` commits to `irnHash`, `seller`, `buyer`, `net`, `vat`, `vatBps`, `issuedAt` and `dueAt`. `PayOrder` commits to `irnHash`, `buyer`, `amount`, `applyVatCredit`, `deadline` and `nonce`. Both signatures use the domain `InvoiceSettlement`, version `1`, the active chain ID and the deployed contract. Nonces are scoped by buyer. Payments update state before tUSD8 transfer calls. A failed transfer reverts every accounting change.

A key grant names the buyer, signer, per-invoice and UTC daily caps, and expiry. The AP key holds no funds. If a call would push either cumulative counter over its cap, the transaction reverts. The on-chain seller address is read from cleared terms. Remittance has a fixed destination set in the constructor.

## MOCK write-back

The bridge reads batches of up to 1,000 blocks and derives fixture status from one settlement address. A payment becomes `PARTIAL` with an NGN amount at the MOCK FX rate or `PAID` with the amount omitted. Both carry the tUSD8 payment transaction hash. A fully paid invoice yields a MOCK VAT report from the same record. The application uses a replayable projection and checks update requests against matching chain events. A restarted process can rebuild the projection from logs. Pending MOCK clearance attestation before registration is held in memory.

## Deferred treasury work

The P0 treasury is an EOA. A Kernel spike can start after a complete public Aevum P0 run. The candidate sequence is a batched approve plus grant UserOperation then a revoke UserOperation through EntryPoint v0.7. Reachability and deployed bytecode checks alone do not demonstrate a working UserOperation.
