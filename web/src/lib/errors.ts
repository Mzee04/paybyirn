import { BaseError, ContractFunctionRevertedError } from "viem";

const messages: Record<string, string> = {
  AlreadyRegistered: "That IRN already has cleared terms on-chain.",
  BadIrn: "The invoice reference format is invalid.",
  BadClearance: "The terms differ from the signed MOCK clearance.",
  VatRateNotAllowed: "The settlement contract rejects that VAT rate.",
  VatMismatch: "The VAT amount differs from the cleared rate.",
  ZeroAmount: "Enter a payment greater than zero.",
  NotPayable: "This invoice is already paid or has been rejected.",
  OrderReplayed: "This signed payment order was already used.",
  AmountTooHigh: "The payment exceeds the outstanding invoice balance.",
  WrongBuyer: "The payment was signed for a different buyer.",
  OrderExpired: "The signed order expired. Try the payment again.",
  OverPerInvoiceCap: "The AP key would exceed its per-invoice spending cap.",
  OverDailyCap: "The AP key would exceed its UTC daily spending cap.",
  KeyNotActive: "The buyer’s AP key is revoked or has no grant.",
  KeyExpired: "The buyer’s AP key grant expired. Grant a new window.",
  BadOrderSignature: "The payment signature is invalid.",
  NothingToRemit: "Bisi has no VAT balance to remit.",
  SafeERC20FailedOperation: "The treasury could not transfer tUSD8. Check its funds and allowance.",
  ERC20InsufficientAllowance: "The treasury needs to approve the settlement contract.",
  ERC20InsufficientBalance: "The buyer treasury needs more tUSD8.",
};

export class DemoError extends Error {
  constructor(message: string, readonly status = 400) { super(message); }
}

export function revertName(error: unknown) {
  if (!(error instanceof BaseError)) return undefined;
  const cause = error.walk((item) => item instanceof ContractFunctionRevertedError);
  return cause instanceof ContractFunctionRevertedError ? cause.data?.errorName : undefined;
}

export function explain(error: unknown) {
  if (error instanceof DemoError) return error.message;
  const name = revertName(error);
  if (name && messages[name]) return messages[name];
  return "The testnet request could not be completed. Check the invoice and try again.";
}
