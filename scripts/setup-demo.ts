import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, createWalletClient, encodeFunctionData, http, isAddress, parseAbi, parseEther, toHex, type Hex, type Address, type Hash } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { AEVUM_LEGACY_GAS_PRICE, aevumTestnet, localAnvil } from "../packages/aevum/src/chain.ts";
import { erc20Abi, TUSD8_ADDRESS } from "../packages/aevum/src/contracts.ts";
import { isAnvilAccount } from "../packages/aevum/src/anvil.ts";
import { broadcastLegacy } from "../packages/aevum/src/legacy.ts";
import { settlementAbi } from "../web/src/lib/settlement-abi.ts";

const target = process.argv[2];
if (target !== "local" && target !== "aevum") throw new Error("Usage: setup-demo.ts local|aevum");
const local = target === "local";
const chain = local ? localAnvil : aevumTestnet;
const url = chain.rpcUrls.default.http[0];
const transport = http(url, { timeout: 10_000 });
const publicClient = createPublicClient({ chain, transport });
const get = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error("Missing " + name);
  return value;
};

const roles = ["TREASURY_OWNER", "RELAYER", "CLEARANCE_SIGNER", "AP", "SUPPLIER", "COLLECTION", "TAX_AUTHORITY"];
const accounts = Object.fromEntries(roles.map(role => {
  const account = privateKeyToAccount(get(role + "_PRIVATE_KEY") as Hex);
  if (isAnvilAccount(account.address) || account.address.toLowerCase() !== get(role + "_ADDRESS").toLowerCase()) {
    throw new Error("Use a fresh matching key for " + role);
  }
  return [role, account];
}));
const owner = accounts.TREASURY_OWNER;
const wallet = createWalletClient({ account: owner, chain, transport });
const aevumSend = (to: Address, gas: bigint, data?: Hex, value?: bigint) => broadcastLegacy({
  client: publicClient, account: owner, chainId: chain.id, to, gas, gasPrice: AEVUM_LEGACY_GAS_PRICE, data, value,
});

if (await publicClient.getChainId() !== chain.id) throw new Error("Unexpected chain ID.");
const mines = async (hash: Hash) => {
  const receipt = await publicClient.waitForTransactionReceipt({ hash, timeout: 70_000, pollingInterval: 1_000, checkReplacement: false });
  if (receipt.status !== "success") throw new Error("Transaction reverted: " + hash);
  return receipt;
};
const tokenBalance = (token: Address, address: Address) =>
  publicClient.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [address] });

if (local) {
  for (const role of ["TREASURY_OWNER", "RELAYER", "SUPPLIER", "COLLECTION"]) {
    await publicClient.request({ method: "anvil_setBalance", params: [accounts[role].address, toHex(parseEther("10"))] } as never);
  }
} else {
  const [gas, tokens] = await Promise.all([publicClient.getBalance({ address: owner.address }), tokenBalance(TUSD8_ADDRESS, owner.address)]);
  if (gas < parseEther(".05") || tokens < 430_000n) throw new Error("Treasury needs testnet gas and at least 0.43 tUSD8. Faucet address " + owner.address);
}

const suffix = target.toUpperCase();
const addrName = "NEXT_PUBLIC_SETTLEMENT_" + suffix;
const blockName = "NEXT_PUBLIC_DEPLOY_BLOCK_" + suffix;
const destination = process.env.WEB_ENV_FILE || "web/.env.local";
let address = process.env[addrName] as Address | undefined;
let block = process.env[blockName];

if (!address || !isAddress(address) || !block || !await publicClient.getCode({ address })) {
  execFileSync("forge", ["script", "script/Deploy.s.sol", "--rpc-url", url, "--broadcast", "--legacy", "--non-interactive", "--offline"], {
    cwd: "contracts", stdio: "inherit", env: process.env,
  });
  const path = "contracts/broadcast/Deploy.s.sol/" + chain.id + "/run-latest.json";
  const run = JSON.parse(readFileSync(path, "utf8"));
  const deployment = run.transactions.find((tx: { contractName: string }) => tx.contractName === "InvoiceSettlement");
  if (!deployment || !isAddress(deployment.contractAddress)) throw new Error("Cannot read the settlement broadcast receipt.");
  const receipt = await mines(deployment.hash);
  address = deployment.contractAddress as Address;
  block = receipt.blockNumber.toString();
  console.log("Settlement deployment:", deployment.hash);
}
const config: Record<string, string> = {
  NEXT_PUBLIC_NETWORKS: target,
  [addrName]: address,
  [blockName]: block,
  CRON_SECRET: get("CRON_SECRET"),
  MOCK_NRS_RSA_PRIVATE_KEY: get("MOCK_NRS_RSA_PRIVATE_KEY"),
  TRUSTED_IP_HEADER: local ? "" : (process.env.TRUSTED_IP_HEADER || "x-vercel-forwarded-for"),
};
for (const role of roles.filter(value => value !== "TAX_AUTHORITY")) {
  config[role + "_PRIVATE_KEY"] = get(role + "_PRIVATE_KEY");
  config[role + "_ADDRESS"] = accounts[role].address;
}
for (const name of ["BUNDLER_URL", "UPSTASH_REDIS_REST_URL", "UPSTASH_REDIS_REST_TOKEN"]) {
  if (process.env[name]) config[name] = process.env[name]!;
}
const envFile = Object.entries(config).map(([name, value]) => name + "='" + value.replaceAll("\n", "\\n") + "'").join("\n") + "\n";
writeFileSync(destination, envFile, { mode: 0o600 });
console.log("Settlement", address, "from block", block);

const contract = { address, abi: settlementAbi } as const;
const [token, signer, collection] = await Promise.all([
  publicClient.readContract({ ...contract, functionName: "token" }),
  publicClient.readContract({ ...contract, functionName: "clearanceSigner" }),
  publicClient.readContract({ ...contract, functionName: "nrsCollection" }),
]);
if (signer.toLowerCase() !== accounts.CLEARANCE_SIGNER.address.toLowerCase() ||
    collection.toLowerCase() !== accounts.COLLECTION.address.toLowerCase() ||
    (!local && token.toLowerCase() !== TUSD8_ADDRESS.toLowerCase())) throw new Error("Deployment parameters do not match this demo.");

if (local) {
  const mintAbi = parseAbi(["function mint(address receiver,uint256 amount)"]);
  if (await tokenBalance(token, owner.address) < 5_000_000n) {
    await mines(await wallet.writeContract({ address: token, abi: mintAbi, functionName: "mint", args: [owner.address, 5_000_000n], type: "legacy" }));
  }
} else {
  for (const [role, target] of [["RELAYER", ".03"], ["SUPPLIER", ".005"], ["COLLECTION", ".005"]] as const) {
    const address = accounts[role].address;
    const delta = parseEther(target) - await publicClient.getBalance({ address });
    if (delta > 0n) console.log(role, "gas funding", (await mines(await aevumSend(address, 21_000n, undefined, delta))).transactionHash);
  }
}
const allowed = await publicClient.readContract({ address: token, abi: erc20Abi, functionName: "allowance", args: [owner.address, address] });
if (allowed < 5_000_000n) {
  const request = { abi: erc20Abi, functionName: "approve", args: [address, 10_000_000n] } as const;
  const hash = local ? await wallet.writeContract({ address: token, ...request, type: "legacy" })
    : await aevumSend(token, 300_000n, encodeFunctionData(request));
  console.log("tUSD8 approval", (await mines(hash)).transactionHash);
}
const { timestamp } = await publicClient.getBlock();
const key = await publicClient.readContract({ ...contract, functionName: "keyOf", args: [owner.address, accounts.AP.address] });
if (!key.active || key.expiry < timestamp + 3600n) {
  const request = {
    ...contract, functionName: "grantKey", args: [accounts.AP.address, 1_000_000n, 5_000_000n, timestamp + 86_400n],
  } as const;
  const hash = local ? await wallet.writeContract({ ...request, type: "legacy" })
    : await aevumSend(address, 300_000n, encodeFunctionData(request));
  console.log("AP key grant", (await mines(hash)).transactionHash);
}
