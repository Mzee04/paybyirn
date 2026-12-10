import "server-only";
import { createPublicClient, createWalletClient, http, isAddress, parseEther, type Address, type Hex } from "viem";
import { nonceManager, privateKeyToAccount } from "viem/accounts";
import { isAnvilAccount, TUSD8_ADDRESS, txUrl } from "@aevum-kit/aevum";
import { network } from "../env";
import { DemoError } from "../errors";
import { settlementAbi } from "../settlement-abi";

export const client = createPublicClient({
  chain: network.chain,
  transport: http(undefined, { timeout: 14_000, retryCount: 1, fetchOptions: { cache: "no-store", headers: { Connection: "close" } } }),
});

const accounts = new Map<string, ReturnType<typeof privateKeyToAccount>>();
export type Role = "RELAYER" | "TREASURY_OWNER" | "CLEARANCE_SIGNER" | "AP" | "SUPPLIER" | "COLLECTION";

export function account(role: Role) {
  const cached = accounts.get(role);
  if (cached) return cached;
  const key = process.env[role + "_PRIVATE_KEY"]?.trim();
  if (!key || !/^0x[\da-f]{64}$/i.test(key)) throw new DemoError("This demo wallet is not configured.", 503);
  const value = privateKeyToAccount(key as Hex, { nonceManager });
  if (isAnvilAccount(value.address)) throw new DemoError("The demo requires fresh testnet wallets.", 503);
  accounts.set(role, value);
  return value;
}

export function roleAddress(role: Role): Address {
  const value = process.env[role + "_ADDRESS"];
  if (value && isAddress(value)) return value;
  return account(role).address;
}

export function settlement() {
  if (!network.settlement || network.deployBlock === undefined) {
    throw new DemoError("The settlement deployment is not configured yet.", 503);
  }
  return { address: network.settlement, abi: settlementAbi } as const;
}

export async function tokenAddress() {
  return network.chain.id === 31337
    ? client.readContract({ ...settlement(), functionName: "token" })
    : TUSD8_ADDRESS;
}

export const minGasBalance = parseEther("0.001");

export async function sender(role: Role) {
  const signer = account(role);
  const [chainId, gas] = await Promise.all([client.getChainId(), client.getBalance({ address: signer.address })]);
  if (chainId !== network.chain.id || ![44005, 440050, 31337].includes(chainId)) {
    throw new DemoError("The configured RPC is on the wrong chain.", 503);
  }
  if (gas < minGasBalance) throw new DemoError("A demo wallet needs more testnet gas.", 503);
  return createWalletClient({ account: signer, chain: network.chain, transport: http(undefined, { timeout: 7_500 }) });
}

export function transaction(hash: Hex, gasUsed?: bigint) {
  return { hash, explorer: network.hasExplorer ? txUrl(hash) : undefined, gasUsed: gasUsed?.toString() };
}

export async function mined(hash: Hex) {
  return client.waitForTransactionReceipt({ hash, timeout: 55_000, pollingInterval: 1_000, checkReplacement: false });
}

export async function successful(hash: Hex) {
  const receipt = await mined(hash);
  if (receipt.status !== "success") throw new DemoError("The transaction reverted. Refresh the chain state before retrying.", 409);
  return receipt;
}
