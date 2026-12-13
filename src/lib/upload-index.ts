import { mkdir, readFile, rename, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { uploadsDirectory } from "@/lib/upload-storage";

export type StoredUpload = {
  id: number;
  firstName: string;
  lastName: string;
  phone: string;
  originalName: string;
  storedName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
};

type IndexFile = { nextId: number; uploads: StoredUpload[] };
const indexPath = path.join(uploadsDirectory, "uploads.json");
let mutationQueue: Promise<void> = Promise.resolve();

async function readIndex(): Promise<IndexFile> {
  try {
    const parsed: unknown = JSON.parse(await readFile(indexPath, "utf8"));
    if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as IndexFile).uploads)) {
      throw new Error("Upload index has an invalid format");
    }
    const index = parsed as IndexFile;
    return {
      nextId: Number.isSafeInteger(index.nextId) && index.nextId > 0
        ? index.nextId
        : Math.max(0, ...index.uploads.map((item) => Number.isSafeInteger(item?.id) ? item.id : 0)) + 1,
      uploads: index.uploads,
    };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return { nextId: 1, uploads: [] };
    throw error;
  }
}

async function writeIndex(index: IndexFile): Promise<void> {
  await mkdir(uploadsDirectory, { recursive: true, mode: 0o700 });
  const temp = path.join(uploadsDirectory, `.uploads-${process.pid}-${Date.now()}-${Math.random().toString(16).slice(2)}.tmp`);
  try {
    await writeFile(temp, JSON.stringify(index), { encoding: "utf8", flag: "wx", mode: 0o600 });
    await rename(temp, indexPath);
  } catch (error) {
    await unlink(temp).catch(() => undefined);
    throw error;
  }
}

async function mutate<T>(operation: (index: IndexFile) => Promise<T> | T): Promise<T> {
  const result = mutationQueue.then(async () => {
    const index = await readIndex();
    const value = await operation(index);
    await writeIndex(index);
    return value;
  });
  mutationQueue = result.then(() => undefined, () => undefined);
  return result;
}

export async function listUploads(): Promise<StoredUpload[]> {
  await mutationQueue;
  return (await readIndex()).uploads;
}

export async function addUpload(upload: Omit<StoredUpload, "id">): Promise<StoredUpload> {
  return mutate((index) => {
    const record = { ...upload, id: index.nextId++ };
    index.uploads.push(record);
    return record;
  });
}

export async function getUpload(id: number): Promise<StoredUpload | undefined> {
  await mutationQueue;
  return (await readIndex()).uploads.find((item) => item.id === id);
}

export async function deleteUpload(id: number): Promise<boolean> {
  return mutate((index) => {
    const position = index.uploads.findIndex((item) => item.id === id);
    if (position < 0) return false;
    index.uploads.splice(position, 1);
    return true;
  });
}
