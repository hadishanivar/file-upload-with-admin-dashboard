import { storedFilePath } from "@/lib/upload-storage";
import { open, type FileHandle } from "node:fs/promises";
import { Readable } from "node:stream";

export const DOWNLOAD_HEADERS = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } as const;

type Downloadable = { storedName: string; originalName: string };

export function downloadError(message: string, status: number) {
  return Response.json({ ok: false, error: message }, { status, headers: DOWNLOAD_HEADERS });
}

export function attachmentHeader(originalName: string) {
  const name = Array.from(originalName.replace(/[\p{Cc}/\\]/gu, "_")).slice(0, 230).join("").trim() || "file";
  const fallback = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

/** Streams a stored file to the client as an attachment download. */
export async function streamDownload(file: Downloadable): Promise<Response> {
  let handle: FileHandle | undefined;
  try {
    handle = await open(storedFilePath(file.storedName), "r");
    const info = await handle.stat();
    if (!info.isFile()) {
      await handle.close();
      return downloadError("فایل روی سرور موجود نیست.", 404);
    }
    const stream = Readable.toWeb(handle.createReadStream()) as unknown as ReadableStream<Uint8Array>;
    return new Response(stream, {
      headers: {
        ...DOWNLOAD_HEADERS,
        "Content-Type": "application/octet-stream",
        "Content-Length": String(info.size),
        "Content-Disposition": attachmentHeader(file.originalName),
      },
    });
  } catch (e) {
    await handle?.close().catch(() => undefined);
    return (e as NodeJS.ErrnoException).code === "ENOENT"
      ? downloadError("فایل روی سرور موجود نیست.", 404)
      : downloadError("دریافت فایل انجام نشد.", 500);
  }
}
