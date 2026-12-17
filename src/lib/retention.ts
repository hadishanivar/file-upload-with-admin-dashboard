import { randomBytes } from "node:crypto";
import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { deleteUpload, listUploads } from "@/lib/upload-index";
import { removeStoredFile, uploadsDirectory } from "@/lib/upload-storage";

/** Retention choices offered in the dashboard, in days. */
export const RETENTION_CHOICES = [1, 3, 7] as const;
export const DEFAULT_RETENTION_DAYS = 3;
/** `null` keeps files forever. */
export type RetentionDays = (typeof RETENTION_CHOICES)[number] | null;

const DAY_MS = 86_400_000;
const settingsPath = path.join(uploadsDirectory, "settings.json");
let settingsQueue: Promise<void> = Promise.resolve();

function isChoice(value: unknown): value is RetentionDays & number {
  return typeof value === "number" && (RETENTION_CHOICES as readonly number[]).includes(value);
}

async function readRetention(): Promise<RetentionDays> {
  try {
    const parsed = JSON.parse(await readFile(settingsPath, "utf8")) as { retentionDays?: unknown };
    if (parsed?.retentionDays === null) return null;
    if (isChoice(parsed?.retentionDays)) return parsed.retentionDays;
    if (parsed?.retentionDays !== undefined) {
      console.warn("[retention] Unknown retentionDays in settings.json; using the default.");
    }
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.warn("[retention] settings.json is unreadable; using the default.");
    }
  }
  return DEFAULT_RETENTION_DAYS;
}

export async function getRetentionDays(): Promise<RetentionDays> {
  await settingsQueue;
  return readRetention();
}

export async function setRetentionDays(value: RetentionDays): Promise<void> {
  if (value !== null && !isChoice(value)) throw new Error("Invalid retention value");
  const operation = settingsQueue.then(async () => {
    await mkdir(uploadsDirectory, { recursive: true, mode: 0o700 });
    const temp = path.join(uploadsDirectory, `.settings-${process.pid}-${Date.now()}-${randomBytes(4).toString("hex")}.tmp`);
    try {
      await writeFile(temp, JSON.stringify({ retentionDays: value }), { encoding: "utf8", flag: "wx", mode: 0o600 });
      await rename(temp, settingsPath);
    } catch (error) {
      await unlink(temp).catch(() => undefined);
      throw error;
    }
  });
  settingsQueue = operation.then(() => undefined, () => undefined);
  return operation;
}

/**
 * Deletes files whose age exceeds their effective expiry: the file's own
 * `retentionDays` override when set, otherwise the global setting.
 * Returns how many records were removed. Safe to call often.
 */
export async function cleanupExpiredUploads(): Promise<number> {
  const globalRetention = await getRetentionDays();
  const expired = (await listUploads()).filter((item) => {
    const effective = item.retentionDays !== undefined ? item.retentionDays : globalRetention;
    if (effective === null) return false;
    const createdAt = Date.parse(item.createdAt);
    return Number.isFinite(createdAt) && createdAt <= Date.now() - effective * DAY_MS;
  });
  for (const item of expired) {
    // Drop the record first so a failed unlink only leaves an invisible
    // orphan on disk instead of a downloadable entry without a file.
    await deleteUpload(item.id);
    await removeStoredFile(item.storedName).catch(() => console.warn(`[retention] Could not delete ${item.storedName}.`));
  }
  return expired.length;
}
