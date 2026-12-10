import { describe, expect, it } from "vitest";
import { BaseError, ContractFunctionRevertedError, encodeErrorResult } from "viem";
import { DemoError, explain, revertName } from "../../../web/src/lib/errors";
import { settlementAbi } from "../../../web/src/lib/settlement-abi";

describe("plain-language contract errors", () => {
  it("decodes the custom errors inside viem's wrapped errors", () => {
    const data = encodeErrorResult({ abi: settlementAbi, errorName: "OverPerInvoiceCap", args: [1_000_000n] });
    const cause = new ContractFunctionRevertedError({ abi: settlementAbi, data, functionName: "payWithOrder" });
    const wrapped = new BaseError("Call reverted", { cause });
    expect(revertName(wrapped)).toBe("OverPerInvoiceCap");
    expect(explain(wrapped)).toMatch(/per-invoice spending cap/);
  });
  it("returns a deliberate UI message", () => {
    expect(explain(new DemoError("The testnet is busy.", 503))).toBe("The testnet is busy.");
  });
  it("leaves internal connection errors out of the UI", () => {
    expect(explain(new Error("Private RPC config"))).not.toContain("Private");
  });
});
