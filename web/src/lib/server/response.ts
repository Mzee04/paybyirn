import "server-only";
import { BaseError } from "viem";
import { mockLabel } from "@paybyirn/nrs";
import { DemoError, explain, revertName } from "../errors";

export function json(value: object, status = 200) {
  return new Response(JSON.stringify(value, (_, item: unknown) => typeof item === "bigint" ? item.toString() : item), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export function respond<T extends object>(action: () => Promise<T>, mock = false, status = 200) {
  const marker = mock ? { _mock: mockLabel } : {};
  return action()
    .then(result => json({ ...result, ...marker }, status))
    .catch((error: unknown) => {
      const known = error instanceof DemoError;
      const code = revertName(error);
      if (!known && !code) {
        const method = error instanceof BaseError
          ? error.metaMessages?.join(" ").match(/"method"\s*:\s*"(eth_[a-zA-Z]+)"/)?.[1]
          : undefined;
        console.error("[paybyirn] request failed:", error instanceof Error ? error.name : "Unknown", method || "");
      }
      return json({ error: explain(error), code, ...marker }, known ? error.status : code ? 409 : 503);
    });
}
