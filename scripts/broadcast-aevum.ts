// SPDX-License-Identifier: MIT
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createPublicClient, encodeDeployData, http, isAddress, keccak256, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { AEVUM_LEGACY_GAS_PRICE, aevumTestnet } from "../packages/aevum/src/chain.ts";
import { TUSD8_ADDRESS } from "../packages/aevum/src/contracts.ts";
import { isAnvilAccount } from "../packages/aevum/src/anvil.ts";
import { settlementAbi } from "../web/src/lib/settlement-abi.ts";

const output = process.argv[2];
if (!output) throw new Error("Pass a path for the public deployment receipt env file.");
const attempt = output + ".attempt";
if (existsSync(output) || existsSync(attempt)) throw new Error("Inspect the existing broadcast receipt or attempt before deploying again.");
const key = process.env.TREASURY_OWNER_PRIVATE_KEY;
if (!key || !/^0x[\da-f]{64}$/i.test(key)) throw new Error("Set the fresh demo treasury key.");
const account = privateKeyToAccount(key as Hex);
if (isAnvilAccount(account.address) || process.env.TREASURY_OWNER_ADDRESS?.toLowerCase() !== account.address.toLowerCase()) {
  throw new Error("Use the fresh PayByIRN treasury key and matching address.");
}

function roleAddress(name: string) {
  const address = process.env[name];
  if (!address || !isAddress(address)) throw new Error("Missing deployment address " + name);
  return address;
}

const artifact = JSON.parse(readFileSync("contracts/out/InvoiceSettlement.sol/InvoiceSettlement.json", "utf8"));
if (!artifact.metadata.compiler.version.startsWith("0.8.24+") || artifact.metadata.settings.evmVersion !== "shanghai") {
  throw new Error("Build with Solidity 0.8.24 and Shanghai before broadcasting.");
}
const bytecode = artifact.bytecode.object as Hex;
const client = createPublicClient({ chain: aevumTestnet, transport: http(undefined, { timeout: 12_000, retryCount: 1 }) });
const confirmedNonce = process.env.AEVUM_CONFIRMED_NONCE;
if (confirmedNonce !== undefined && !/^\d{1,9}$/.test(confirmedNonce)) throw new Error("Supply a confirmed, unused treasury nonce.");
const [id, balance, nonce, tusd8] = await Promise.all([
  client.getChainId(),
  client.getBalance({ address: account.address }),
  confirmedNonce === undefined
    ? client.getTransactionCount({ address: account.address, blockTag: "latest" })
    : Promise.resolve(Number(confirmedNonce)),
  client.getCode({ address: TUSD8_ADDRESS }),
]);
if (id !== 44005 || !tusd8 || tusd8 === "0x") throw new Error("The RPC is missing Aevum tUSD8.");
const gas = 4_000_000n;
const gasPrice = AEVUM_LEGACY_GAS_PRICE;
if (balance < gas * gasPrice + 50_000_000_000_000_000n) {
  throw new Error("Check Aevum gas price and the treasury's tQDAY balance.");
}
const args = [
  TUSD8_ADDRESS,
  roleAddress("CLEARANCE_SIGNER_ADDRESS"),
  roleAddress("COLLECTION_ADDRESS"),
  roleAddress("TAX_AUTHORITY_ADDRESS"),
] as const;
const data = encodeDeployData({ abi: settlementAbi, bytecode, args });
const serializedTransaction = await account.signTransaction({
  chainId: id, data, value: 0n, type: "legacy", gas, gasPrice, nonce,
});
const transactionHash = keccak256(serializedTransaction);
writeFileSync(attempt, transactionHash + "\n", { flag: "wx" });
console.log("Aevum deployment transaction", transactionHash);
const submitted = await client.sendRawTransaction({ serializedTransaction });
if (submitted !== transactionHash) throw new Error("Aevum returned a different transaction hash.");

const receipt = await client.waitForTransactionReceipt({ hash: transactionHash, timeout: 90_000, pollingInterval: 1000 });
if (receipt.status !== "success" || !receipt.contractAddress) throw new Error("Aevum deployment did not succeed.");
const code = await client.getCode({ address: receipt.contractAddress });
if (!code) throw new Error("No contract bytecode at the deployment address.");
const actual = Buffer.from(code.slice(2), "hex");
const expected = Buffer.from(artifact.deployedBytecode.object.slice(2), "hex");
for (const locations of Object.values(artifact.deployedBytecode.immutableReferences) as Array<Array<{ start: number; length: number }>>) {
  for (const { start, length } of locations) {
    actual.fill(0, start, start + length);
    expected.fill(0, start, start + length);
  }
}
if (!actual.equals(expected)) throw new Error("Deployed runtime differs from the local artifact.");
const values = {
  NEXT_PUBLIC_SETTLEMENT_AEVUM: receipt.contractAddress,
  NEXT_PUBLIC_DEPLOY_BLOCK_AEVUM: receipt.blockNumber.toString(),
  AEVUM_DEPLOY_TX: transactionHash,
  AEVUM_DEPLOY_GAS: receipt.gasUsed.toString(),
  AEVUM_RUNTIME_HASH: keccak256(code),
};
writeFileSync(output, Object.entries(values).map(([name, value]) => name + "=" + value).join("\n") + "\n", { flag: "wx" });
console.log("Aevum settlement", receipt.contractAddress, "block", receipt.blockNumber.toString(), "gas", receipt.gasUsed.toString());
console.log("Compiled runtime matches after masking Solidity immutable slots.");
