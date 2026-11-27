import crypto from "node:crypto";
import { getEnv } from "@/lib/env";

function deriveScrypt(
  password: string,
  salt: string,
  keylen: number,
  options: crypto.ScryptOptions
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    crypto.scrypt(password, salt, keylen, options, (err, derivedKey) => {
      if (err) reject(err);
      else resolve(derivedKey);
    });
  });
}

const SCRYPT_N = 16384;
const SCRYPT_R = 8;
const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = await deriveScrypt(password, salt, SCRYPT_KEYLEN, {
    N: SCRYPT_N,
    r: SCRYPT_R,
    p: SCRYPT_P,
  });

  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(
  password: string,
  storedHash: string
): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 6 || parts[0] !== "scrypt") {
    return false;
  }

  const N = Number(parts[1]);
  const r = Number(parts[2]);
  const p = Number(parts[3]);
  const salt = parts[4];
  const expectedHex = parts[5];

  if (!salt || !expectedHex || !Number.isFinite(N) || !Number.isFinite(r) || !Number.isFinite(p)) {
    return false;
  }

  const expectedBuf = Buffer.from(expectedHex, "hex");
  const derived = await deriveScrypt(password, salt, expectedBuf.length, {
    N,
    r,
    p,
  });

  if (derived.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(derived, expectedBuf);
}

export function generateOpaqueToken(byteLength = 32): string {
  return crypto.randomBytes(byteLength).toString("base64url");
}

export function generateShortCode(byteLength = 6): string {
  return crypto.randomBytes(byteLength).toString("hex").toUpperCase();
}

export type TokenPurpose = "session" | "invitation" | "reset" | "ip" | "clue";

export function hashSecretToken(rawToken: string, purpose: TokenPurpose): string {
  const env = getEnv();
  const secret =
    purpose === "session" ? env.SESSION_SECRET : env.INVITATION_HMAC_SECRET;

  return crypto
    .createHmac("sha256", secret)
    .update(`${purpose}:${rawToken}`)
    .digest("hex");
}

export function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}
