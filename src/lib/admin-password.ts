import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

export const ADMIN_ACCOUNT_ID = "admin";
export const MAX_PASSWORD_BYTES = 1024;

function derive(password: string, salt: Buffer): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 }, (error, hash) => {
      if (error) reject(error);
      else resolve(hash);
    });
  });
}

export async function hashAdminPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await derive(password, salt);
  return `scrypt-v1$${salt.toString("hex")}$${hash.toString("hex")}`;
}

export async function verifyAdminPassword(password: string, verifier: string): Promise<boolean> {
  const match = /^scrypt-v1\$([\da-f]{32})\$([\da-f]{128})$/.exec(verifier);
  if (!match) return false;
  const [, salt, expected] = match;
  const actual = await derive(password, Buffer.from(salt, "hex"));
  return timingSafeEqual(actual, Buffer.from(expected, "hex"));
}
