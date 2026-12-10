import {
  constants, createHash, createHmac, createPrivateKey, createPublicKey, privateDecrypt, publicEncrypt, timingSafeEqual,
} from "node:crypto";
import { validIrn } from "./index";

export function qrCodec(pem: string) {
  const privateKey = createPrivateKey(pem.replaceAll("\\n", "\n"));
  const publicKey = createPublicKey(privateKey);
  const certificate = createHash("sha256").update(publicKey.export({ type: "spki", format: "der" })).digest("base64");
  const secret = createHash("sha256").update(privateKey.export({ type: "pkcs8", format: "der" })).digest();
  const sign = (encrypted: string) => createHmac("sha256", secret).update("PayByIRN MOCK QR: ").update(encrypted).digest();
  const padding = constants.RSA_PKCS1_PADDING;

  return {
    encrypt(irn: string, timestamp: number) {
      if (!validIrn(irn) || !Number.isSafeInteger(timestamp) || timestamp <= 0) throw new Error("Invalid IRN or timestamp.");
      const payload = Buffer.from(JSON.stringify({ irn: `${irn}.${timestamp}`, certificate }));
      const encrypted = publicEncrypt({ key: publicKey, padding }, payload).toString("base64");
      // Verify provenance before decrypting a public input. Only ciphertext produced by this MOCK is accepted.
      return { encrypted, proof: sign(encrypted).toString("base64url") };
    },
    verify(encrypted: unknown, proof: unknown) {
      if (typeof encrypted !== "string" || !/^[A-Za-z0-9+/]{342}==$/.test(encrypted) ||
          typeof proof !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(proof) ||
          !timingSafeEqual(sign(encrypted), Buffer.from(proof, "base64url"))) throw new Error("The MOCK QR is invalid.");
      const decoded = JSON.parse(privateDecrypt({ key: privateKey, padding }, Buffer.from(encrypted, "base64")).toString());
      const [irn, unix] = decoded.irn.split(".");
      if (!validIrn(irn) || !/^\d+$/.test(unix) || decoded.certificate !== certificate) throw new Error("The MOCK QR is invalid.");
      return { irn, timestamp: Number(unix), certificate };
    },
  };
}
