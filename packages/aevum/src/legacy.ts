// SPDX-License-Identifier: MIT
import { BaseError, keccak256, TimeoutError, type Address, type Hex, type LocalAccount, type PublicClient } from "viem";

interface LegacyBroadcast {
  client: PublicClient;
  account: LocalAccount;
  chainId: number;
  gasPrice: bigint;
  gas: bigint;
  to: Address;
  data?: Hex;
  value?: bigint;
}

function rpcTimedOut(error: unknown) {
  return error instanceof BaseError && error.walk(cause => cause instanceof TimeoutError) instanceof TimeoutError;
}

async function confirmedNonce(client: PublicClient, address: Address, chainId: number) {
  try {
    return await client.getTransactionCount({ address, blockTag: "latest" });
  } catch (error) {
    if (chainId !== 44005 || !rpcTimedOut(error)) throw error;
    // Writes only use isolated demo accounts. Confirmed outgoing receipts provide a
    // recovery path when the public RPC's nonce endpoint is temporarily unreachable.
    const response = await fetch(
      `https://explorer-test.qday.info/api/v2/addresses/${address}/transactions?filter=from`,
      { cache: "no-store", signal: AbortSignal.timeout(8_000) },
    );
    if (!response.ok) throw error;
    const history = await response.json() as {
      items?: Array<{ nonce?: number; block_number?: number; from?: { hash?: string } }>;
    };
    if (!Array.isArray(history.items)) throw error;
    const confirmed = history.items.filter(tx =>
      Number.isInteger(tx.block_number) && tx.from?.hash?.toLowerCase() === address.toLowerCase() &&
      Number.isInteger(tx.nonce) && tx.nonce! >= 0,
    );
    if (history.items.length && !confirmed.length) throw error;
    return confirmed.reduce((next, tx) => Math.max(next, tx.nonce! + 1), 0);
  }
}

export async function broadcastLegacy({ client, account, chainId, gasPrice, gas, to, data, value }: LegacyBroadcast) {
  // The callers serialize writes from these wallets and wait for each receipt. Aevum's
  // pending nonce and fee-quote RPC methods can time out while the latest state is available.
  const nonce = await confirmedNonce(client, account.address, chainId);
  const serializedTransaction = await account.signTransaction({
    type: "legacy", chainId, nonce, to, data, value, gasPrice, gas,
  });
  const hash = keccak256(serializedTransaction);
  try {
    const submitted = await client.sendRawTransaction({ serializedTransaction });
    if (submitted !== hash) throw new Error("RPC returned the wrong transaction hash.");
  } catch (error) {
    if (!rpcTimedOut(error)) throw error;
    // The node may have accepted the signed bytes before the response timed out.
    // Return the deterministic hash so the caller can poll for a mined receipt.
  }
  return hash;
}
