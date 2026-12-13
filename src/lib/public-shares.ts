import { createHash, randomBytes, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { copyFile, mkdir, open, readFile, rename, stat, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { publicDownloadsDirectory, storedFilePath, uploadsDirectory } from "@/lib/upload-storage";

export type PublicShare = {
  tokenHash: string;
  storedName: string;
  downloadName: string;
  createdAt: string;
  expiresAt: string;
};

const sharesPath = path.join(uploadsDirectory, "public-shares.json");
const lockPath = path.join(uploadsDirectory, ".public-shares.lock");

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

async function writeShares(shares: PublicShare[]) {
  const tempPath = path.join(uploadsDirectory, `.shares-${process.pid}-${Date.now()}-${randomBytes(6).toString("hex")}.tmp`);
  try {
    await writeFile(tempPath, JSON.stringify(shares), { encoding: "utf8", flag: "wx", mode: 0o600 });
    await rename(tempPath, sharesPath);
  } catch (error) {
    await unlink(tempPath).catch(() => undefined);
    throw error;
  }
}

async function withShareLock<T>(operation: () => Promise<T>): Promise<T> {
  await mkdir(uploadsDirectory, { recursive: true, mode: 0o700 });
  await mkdir(publicDownloadsDirectory, { recursive: true, mode: 0o700 });
  let handle;
  for (let attempt = 0; attempt < 600; attempt += 1) {
    try {
      handle = await open(lockPath, "wx", 0o600);
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "EEXIST") throw error;
      try {
        const info = await stat(lockPath);
        if (Date.now() - info.mtimeMs > 60_000) await unlink(lockPath);
      } catch (statError) {
        if ((statError as NodeJS.ErrnoException).code !== "ENOENT") throw statError;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  if (!handle) throw new Error("Timed out waiting for the public share index lock");
  const heartbeat = setInterval(() => { void handle?.utimes(new Date(), new Date()).catch(() => undefined); }, 10_000);
  heartbeat.unref?.();
  try {
    return await operation();
  } finally {
    clearInterval(heartbeat);
    await handle.close().catch(() => undefined);
    await unlink(lockPath).catch(() => undefined);
  }
}

function tokenDigest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createPublicShare(input: {
  sourceName: string;
  downloadName: string;
  createdAt: string;
  expiresAt: string;
}) {
  const token = randomBytes(32).toString("base64url");
  const storedName = `share-${randomUUID()}.bin`;
  const sourcePath = storedFilePath(input.sourceName);
  const copyPath = path.join(publicDownloadsDirectory, storedName);
  const record: PublicShare = {
    tokenHash: tokenDigest(token),
    storedName,
    downloadName: input.downloadName,
    createdAt: input.createdAt,
    expiresAt: input.expiresAt,
  };

  await withShareLock(async () => {
    await copyFile(sourcePath, copyPath, constants.COPYFILE_EXCL);
    try {
      const shares = await readShares();
      shares.push(record);
      await writeShares(shares);
    } catch (error) {
      await unlink(copyPath).catch(() => undefined);
      throw error;
    }
  });
  return token;
}
