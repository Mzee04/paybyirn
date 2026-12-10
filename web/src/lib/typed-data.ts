import { keccak256, stringToHex, type Address } from "viem";

export const irnHash = (irn: string) => keccak256(stringToHex(irn));
export const settlementDomain = (chainId: number, verifyingContract: Address) =>
  ({ name: "InvoiceSettlement", version: "1", chainId, verifyingContract }) as const;

export const clearanceTypes = {
  Clearance: [
    { name: "irnHash", type: "bytes32" },
    { name: "seller", type: "address" },
    { name: "buyer", type: "address" },
    { name: "net", type: "uint128" },
    { name: "vat", type: "uint128" },
    { name: "vatBps", type: "uint16" },
    { name: "issuedAt", type: "uint64" },
    { name: "dueAt", type: "uint64" },
  ],
} as const;

export const payOrderTypes = {
  PayOrder: [
    { name: "irnHash", type: "bytes32" },
    { name: "buyer", type: "address" },
    { name: "amount", type: "uint128" },
    { name: "applyVatCredit", type: "bool" },
    { name: "deadline", type: "uint64" },
    { name: "nonce", type: "bytes32" },
  ],
} as const;
