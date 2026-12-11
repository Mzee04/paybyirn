# PayByIRN verification

## Public Aevum deployment

Chain **44005**. Shanghai Solidity 0.8.24 deployed and verified by matching the compiled runtime with its immutable slots masked. This bytecode check was performed against the public RPC. Explorer source verification is pending.

- Settlement contract [`0x54600fEa35ED66F2AdD360eCECd4eB65FffeB676`](https://explorer-test.qday.info/address/0x54600fEa35ED66F2AdD360eCECd4eB65FffeB676), deployment block **5,362,730**.
- The [public production source snapshot](https://github.com/Mzee04/paybyirn/tree/659a99a20d85fda4c5628a657a14e6c6df9414e3) has the same Solidity source, compiler settings and dependency pins as the contract deployment. The original local commit was `2ed356bdde35a3e0dd5019d382a3592a91c8b300`.
- Runtime bytecode keccak256 `0x1724465a0bfbfd0794d1675c5bf4d4a6a9676a6d736ce4f6e7f1a54a61382dd0`.
- Vercel production is public, and Vercel Authentication is disabled. All NRS clearance, status and collection in PayByIRN are MOCK. [Live demo](https://paybyirn.vercel.app/demo) · [Vercel deployment](https://vercel.com/allahumuhyy767-3163s-projects/paybyirn/G4oRRfaMbctjPRF5CWWUXRGSSokm)

### Public Vercel payment on 11 December 2026

The public production API registered and settled `BIRN0D36EC445302AFFF-PBIRN001-20261211` without authentication. The mined tUSD8 transfer logs show **0.430000 tUSD8** debited from the buyer and **0.400000 tUSD8** transferred to the supplier. The `InvoicePaid` event records the remaining **0.030000 tUSD8** as VAT. MOCK NRS returned `PAID` with the same settlement hash. [Invoice proof](https://paybyirn.vercel.app/invoice/BIRN0D36EC445302AFFF-PBIRN001-20261211)

| Operation | Block | Gas used | Hosted API round trip | Explorer |
|---|---:|---:|---:|---|
| Registration | 5381768 | 157,299 | 6.025 s | [Receipt](https://explorer-test.qday.info/tx/0xb953d73a2faf20092c0e955517301cde0bf754e6e36d84dbc0cb462edce47fc0) |
| Payment | 5381774 | 250,157 | 13.472 s | [Receipt](https://explorer-test.qday.info/tx/0xd777275abdb9714612d59ff56da08d62116ce115a86becbfe8c5cf08a5c5fdfd) |

### Deployment and seeding receipts

| Action | Block | Gas used | Aevum receipt |
|---|---:|---:|---|
| Deploy InvoiceSettlement | 5362730 | 2,778,072 | [`0x85c13bce3a…`](https://explorer-test.qday.info/tx/0x85c13bce3a1cb9e37efe5a8e090e4167fecfa7a6eac781876b4b65f761adef85) |
| Fund relayer gas | 5362840 | 21,000 | [`0x79a78df410…`](https://explorer-test.qday.info/tx/0x79a78df410e3b76f996ab344578dc17ad8802e1a6f8941f0f179a1c3013eda37) |
| Fund supplier gas | 5362843 | 21,000 | [`0x7123a77d89…`](https://explorer-test.qday.info/tx/0x7123a77d89fd761df23a1726735f1bfd025f6602075f33f42d923252397ff639) |
| Fund MOCK collection gas | 5362846 | 21,000 | [`0xab225f0f18…`](https://explorer-test.qday.info/tx/0xab225f0f187ffb9195edd57fa7f4db3d172c2e449d51b304ff9c3e2669be2681) |
| Approve tUSD8 allowance | 5362849 | 55,580 | [`0x4a3c99dd26…`](https://explorer-test.qday.info/tx/0x4a3c99dd26e6eb92b7908bea3eea677cce2bc5b4abc4f979b7501ebb9a8572eb) |
| Seed scoped AP key | 5362852 | 70,974 | [`0x46d50d1ddb…`](https://explorer-test.qday.info/tx/0x46d50d1ddb831967c1b1f215c79c4f13817ad84d9943d9e9cbe5512d1ba13989) |

### Live demo receipts

Invoice `BIRND6C4ACD9FCB02EE9-PBIRN001-20261210` settled on Aevum with **0.400000 tUSD8** to the supplier and **0.030000 tUSD8** reserved. The deployed contract recovered the scoped AP signer and applied its grant. The funded demo treasury submitted the two transactions directly after the relayer's receipt polling timed out.

The production build's MOCK confirmation endpoint and browser invoice proof showed **PAID** and the exact `InvoicePaid` transaction hash. The proof page links both explorer receipts.

| Action | Status | Block | Gas used | Aevum receipt |
|---|---|---:|---:|---|
| Register cleared invoice | Mined | 5364280 | 158,001 | [Registration](https://explorer-test.qday.info/tx/0x62c4f0954d2fd15a107c79082a5d433ae641094eec1a8987565f398f4e77d234) |
| Settle cleared invoice | Mined | 5364289 | 250,157 | [Payment](https://explorer-test.qday.info/tx/0x439050b031306852cf81a8e3cc10f09c45987b00d448562cb1fb6207d713c236) |
| Edit the cleared terms | Reverted | 5364367 | 60,653 | [`0x84c5a639c0…`](https://explorer-test.qday.info/tx/0x84c5a639c061dc533e6a078f8c60f5c6de5f63da4da6b21f691837de69b391f1) |
| Submit a disallowed VAT rate | Reverted | 5364377 | 50,725 | [`0x62d2d0d966…`](https://explorer-test.qday.info/tx/0x62d2d0d966748ac8aba9f63f50c83ac2b509a0a9d2a6ffb20b72a21bc429b713) |
| Submit a new order for the paid IRN | Reverted | 5364383 | 35,694 | [`0x4d212b1fd1…`](https://explorer-test.qday.info/tx/0x4d212b1fd1f933408e988cc8945600fb5ecf9540b290dbcd5bfb9350bc638dda) |
| Register an over-cap fixture | Mined | 5364395 | 157,311 | [`0x317ac6b3c5…`](https://explorer-test.qday.info/tx/0x317ac6b3c597942955fc44cf4556ec1859c6c4f1cba2506da0468329dac9e6c5) |
| Pay above the scoped cap | Reverted | 5364399 | 55,806 | [`0x6b252ba563…`](https://explorer-test.qday.info/tx/0x6b252ba56323c61edc14b7e07d06fc2d0a651fc719992d2b693ef3aa93741532) |
| Revoke the AP key | Mined | 5364404 | 28,580 | [`0xe40946ffe4…`](https://explorer-test.qday.info/tx/0xe40946ffe4b71c5f2348acff08c19e162442a979d19047c4c1e1621b1cf1833b) |
| Register a fresh invoice for revoked-key test | Mined | 5364412 | 157,771 | [`0x9f72fade14…`](https://explorer-test.qday.info/tx/0x9f72fade145aac5b053244a2e635bd894eed86f9765a7096b946a8a5dc135678) |
| Pay with the revoked key | Reverted | 5364419 | 50,512 | [`0xdc2b24ce35…`](https://explorer-test.qday.info/tx/0xdc2b24ce35bd59b218e615b5eb3c97288c7eabc0495a766233ce77ec578167ac) |
| Remit reserved VAT to MOCK collection | Mined | 5364423 | 65,404 | [`0x1c24662e70…`](https://explorer-test.qday.info/tx/0x1c24662e705c9805e31c06e6cb2a104f1c4a99fa4d178586670196f8729f43b6) |
| Restore the demo AP grant | Mined | 5364446 | 36,774 | [`0x7d0f22e3ca…`](https://explorer-test.qday.info/tx/0x7d0f22e3cad6496e4faad8ab64b4dc567810f792f7b38219584f22fbac786258) |

The 12 demo receipts above cover five mined reverts. The funded treasury submitted them directly to the same contract during a public RPC slowdown. The production application independently replayed the successful payment and recovered its MOCK write-back. The remittance event transferred exactly **0.030000 tUSD8** to the MOCK collection wallet. The subsequent grant restored the AP key to Active.

### Normal web API verification

The production Next.js build running on localhost subsequently issued and paid a second real Aevum invoice, `BIRN69C319F730D4DF1B-PBIRN001-20261210`, through the standard relayer. The payment response showed **PAID**, an exact **0.400000 / 0.030000 tUSD8** split, and a MOCK write-back reference matching the confirmed payment hash. Times are measured HTTP round trips from the test client to the production app, including Aevum receipt processing and MOCK write-back.

| Operation | Block | Gas used | Measured round trip | Aevum receipt |
|---|---:|---:|---:|---|
| Issue invoice | 5364576 | 157,081 | 11.977 s | [Receipt](https://explorer-test.qday.info/tx/0x84ce37a384ae6d6caaefeab42232d6ff4250d4dbaa819c9c4b8cd035eb79717a) |
| Pay and update MOCK status | 5364584 | 215,957 | 23.492 s | [Receipt](https://explorer-test.qday.info/tx/0xe425698bc5768da36e895a19391d7a20019c6fc6732d3748827a19980d668ace) |

The admin recycle route remitted the latest **0.030000 tUSD8** reserve and recovered **0.860000 tUSD8** from the two demo payments. The production health endpoint then reported chain 44005, ready, and a treasury balance of **5.000000 tUSD8**. [Additional MOCK remittance](https://explorer-test.qday.info/tx/0xa5a701cd7099e518f03201f87dc3924f440224c3514e2385cc8ffada4c01756e) · [Supplier sweep](https://explorer-test.qday.info/tx/0x733bf72affbc9475ee83301ac328ec06e10c7626792d305e9572a4efa46c28d9) · [MOCK collection sweep](https://explorer-test.qday.info/tx/0xbf7da7c4596a3dfae87168c7acfdb9ab3d5fb534bb59c4f768f65949a9948056)

Earlier relayer calls timed out during periods of public RPC instability. The browser and MOCK confirmation checks used a locally served production build connected to the public testnet. The hosted API later passed the distinct run documented above. A phone check over mobile data is still pending.

## Test results

| Check | Measured result |
|---|---|
| Foundry local | 51 passed, including 46 unit cases, 4 fuzz cases at 1,024 runs each, and 1 suite covering 6 stateful invariants at 128 sequences and 5,120 calls. |
| Foundry fork against Aevum RPC | 6 passed. Real tUSD8 transferFrom, partial payment, remittance, allowance failure and revocation. One address/code check. |
| Vitest | 40 passed. IRN, invoice validation, integer VAT, mock payment transitions, QR and error handling. |
| Shanghai bytecode scan | 2 deployment and runtime bytecode blobs passed for product Solidity. |
| Planted bug checks | 3 changes made their expected test fail. Per-invoice cap comparison, nonce replay check, and VAT mismatch check. |
| Browser | Local no-wallet grant, issue, encrypted QR, pay, PAID write-back, tampered terms revert, revoke and revoked-key revert passed. Public invoice history, VAT ledger, and both Mermaid diagrams rendered. Layout inspected at 390 px. |
| API | Digest parity, MOCK QR verification, duplicate PATCH, VAT report and bridge replay passed. A separate two-payment API run produced MOCK PARTIAL with ₦322.50, then PAID with no amount. Both references matched their receipts. |

## Local end-to-end receipts

The production Next.js build ran against Shanghai Anvil with a local tUSD8 stand-in. Its fresh process rebuilt the earlier PAID invoice and the exact receipt reference without a shared store. These gas and timing measurements belong to localhost and the transaction hashes belong to chain **31337**. The scripted remittance matched the reserved VAT.

- Demo http://127.0.0.1:3019
- IRN `BIRNFFACA85D64FCA8DA-PBIRN001-20261210`
- InvoiceSettlement `0xf039522bb94b63ce8e0517074fc520978b7924d5`
- Issue API round trip 24 ms. Payment API round trip to MOCK PAID 9 ms.
- Solidity and viem clearance and payment digests matched. The encrypted MOCK QR decoded to the same IRN.

| Action | Outcome | Gas used | Block | Transaction |
|---|---|---:|---:|---|
| Grant AP key | success | 36774 | 37 | `0x7bb256a4e2f0958ea856b5ecae1f4bef633722f9925a9f80e30bcf872d464ca3` |
| Register cleared invoice | success | 158219 | 38 | `0x196987dd5981bf0e52ef613dc15f4832fd098f23768d75079b8d79032fc2c51c` |
| Settle invoice | success | 202515 | 39 | `0xbd473bf0ccdabd67b2902f5ff9d814cbcc029fb274bacf2285d0591162febc13` |
| Edited cleared terms | reverted | 60859 | 40 | `0xf0fdbbc252d9bbf78923fc99bc808009ef50f8be26e46a2bb9fa4c34c60700e1` |
| Disallowed VAT rate | reverted | 49793 | 41 | `0xfa7109937c117662ea448634e0c6b78f618eb0396d0b6dfdc080191f1e248f65` |
| Double payment | reverted | 35682 | 42 | `0xbf60c3d179303d6e7bb33fd7690efeb0e7f66a1913e6d8b2a7cafdc08fb46a6e` |
| Register negative-test invoice | success | 156839 | 43 | `0x1082130fd7137c7a6dbea4e28dfe74b62f4030a0960c93d1033879d2c7c468bd` |
| Over-cap payment | reverted | 55794 | 44 | `0x6c87e2b87dc496c772bf9a7e1298e0b83ee8f402a2d6c476d5179ae24c075948` |
| Revoke AP key | success | 28580 | 45 | `0x69afa01a3bf2bcdb779708954ea2547b230768b4d4a97d9ce55fdf6b1bc9bfdc` |
| Register negative-test invoice | success | 156379 | 46 | `0xaaa2b2d0062566d1a5b29ed3c5614b5ac0ff487fe0220a6891af3190a41625d0` |
| Payment with revoked key | reverted | 50500 | 47 | `0xdb23e58064899c6da43f30c1418867752948b2bd280129411de1741da2261db7` |
| Remit VAT to MOCK collection | success | 39884 | 48 | `0xf9e04012c60ea020a6e6ebe179cbd4ab8303eaf6c819c21f0b2520c629b45479` |
