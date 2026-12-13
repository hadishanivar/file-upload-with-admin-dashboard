import { randomUUID } from "node:crypto";
import { unlink } from "node:fs/promises";
import path from "node:path";

export const uploadsDirectory = path.resolve(
  process.env.UPLOAD_DIR || path.join(/* turbopackIgnore: true */ process.cwd(), "uploads"),
);
export const publicDownloadsDirectory = path.resolve(
  /* turbopackIgnore: true */ process.env.PUBLIC_DOWNLOADS_DIR || path.join(path.dirname(uploadsDirectory), "public-downloads"),
);

const storageRuntime = globalThis as typeof globalThis & { __nikanActiveUploads?: Set<string> };
export const activeUploads = (storageRuntime.__nikanActiveUploads ??= new Set());

export function createStoredName(): string {
  return `nikan-${randomUUID()}.bin`;
}

export function isManagedFile(name: string): boolean {
  return /^(?:nikan-[\da-f-]{36}\.bin|\d{13}-[\da-f-]{36}(?:\.[^/\\]{0,23})?)$/i.test(name);
}

export function storedFilePath(storedName: string): string {
  if (!storedName || /[/\\\0]/.test(storedName) || (path.sep === "\\" && storedName.includes(":"))) {
    throw new Error("Invalid upload storage name");
  }
  const result = path.resolve(/* turbopackIgnore: true */ uploadsDirectory, storedName);
  if (path.dirname(result) !== uploadsDirectory) throw new Error("Invalid upload storage path");
  return result;
}

export async function removeStoredFile(name: string): Promise<void> {
  try {
    await unlink(storedFilePath(name));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
}
