import { generateKeyPairSync, randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";

const output = process.argv[2] ?? ".env.wallets";
const roles = ["TREASURY_OWNER", "RELAYER", "CLEARANCE_SIGNER", "AP", "SUPPLIER", "COLLECTION", "TAX_AUTHORITY"];
const lines = [];
let faucetAddress = "";
for (const role of roles) {
  const key = generatePrivateKey();
  const { address } = privateKeyToAccount(key);
  lines.push(role + "_PRIVATE_KEY=" + key, role + "_ADDRESS=" + address);
  if (role === "TREASURY_OWNER") faucetAddress = address;
}
const { privateKey } = generateKeyPairSync("rsa", {
  modulusLength: 2048,
  privateKeyEncoding: { type: "pkcs8", format: "pem" },
  publicKeyEncoding: { type: "spki", format: "pem" },
});
lines.push("MOCK_NRS_RSA_PRIVATE_KEY='" + privateKey.trim().replaceAll("\n", "\\n") + "'");
lines.push("CRON_SECRET=" + randomBytes(32).toString("hex"));
writeFileSync(output, lines.join("\n") + "\n", { mode: 0o600, flag: "wx" });
console.log("Treasury faucet address " + faucetAddress);
