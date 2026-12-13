import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { uploadsDirectory } from "@/lib/upload-storage";

export type PublicShare = {
  tokenHash: string;
  storedName: string;
  downloadName: string;
  createdAt: string;
};

const sharesPath = path.join(uploadsDirectory, "public-shares.json");
let queue: Promise<void> = Promise.resolve();

async function readShares(): Promise<PublicShare[]> {
  try {
    const value: unknown = JSON.parse(await readFile(sharesPath, "utf8"));
    if (!Array.isArray(value)) throw new Error("Public shares index has an invalid format");
    return value as PublicShare[];
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

function tokenDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createPublicShare(input: Omit<PublicShare, "tokenHash">) {
  const token = randomBytes(32).toString("base64url");
  const record = { ...input, tokenHash: tokenDigest(token) };
  const operation = queue.then(async () => {
    const shares = await readShares();
    shares.push(record);
    await mkdir(uploadsDirectory, { recursive: true, mode: 0o700 });
    const tempPath = path.join(uploadsDirectory, `.shares-${process.pid}-${Date.now()}-${randomBytes(6).toString("hex")}.tmp`);
    try {
      await writeFile(tempPath, JSON.stringify(shares), { encoding: "utf8", flag: "wx", mode: 0o600 });
      await rename(tempPath, sharesPath);
    } catch (error) {
      await unlink(tempPath).catch(() => undefined);
      throw error;
    }
  });
  queue = operation.then(() => undefined, () => undefined);
  await operation;
  return token;
}

export async function findPublicShare(token: string): Promise<PublicShare | undefined> {
  await queue;
  const digest = tokenDigest(token);
  return (await readShares()).find((share) => share.tokenHash === digest);
}
