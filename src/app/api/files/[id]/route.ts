import { db } from "@/db";
import { uploads } from "@/db/schema";
import { isAdminAuthenticated, isSameOriginAdminRequest } from "@/lib/auth";
import { removeStoredFile, storedFilePath } from "@/lib/upload-storage";
import { eq } from "drizzle-orm";
import { open, type FileHandle } from "node:fs/promises";
import { Readable } from "node:stream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
type Context = { params: Promise<{ id: string }> };

function error(message: string, status: number) {
  return Response.json({ ok: false, error: message }, { status, headers: PRIVATE_HEADERS });
}

async function findFile({ params }: Context) {
  if (!(await isAdminAuthenticated())) return error("دسترسی غیرمجاز.", 401);

  const { id } = await params;
  const recordId = Number(id);
  if (!/^\d+$/.test(id) || !Number.isInteger(recordId) || recordId <= 0 || recordId > 2_147_483_647) {
    return error("شناسهٔ فایل نامعتبر است.", 400);
  }

  const [record] = await db.select().from(uploads).where(eq(uploads.id, recordId)).limit(1);
  return record ?? error("فایل پیدا نشد.", 404);
}

function attachment(originalName: string) {
  const name = Array.from(originalName.replace(/[\p{Cc}/\\]/gu, "_")).slice(0, 230).join("").trim() || "file";
  const fallback = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

export async function GET(_request: Request, context: Context) {
  let handle: FileHandle | undefined;
  try {
    const file = await findFile(context);
    if (file instanceof Response) return file;

    handle = await open(storedFilePath(file.storedName), "r");
    const info = await handle.stat();
    if (!info.isFile()) {
      await handle.close();
      return error("فایل روی سرور موجود نیست.", 404);
    }
    const disposition = attachment(file.originalName);
    const stream = Readable.toWeb(handle.createReadStream()) as unknown as ReadableStream<Uint8Array>;
    return new Response(stream, {
      headers: {
        ...PRIVATE_HEADERS,
        "Content-Type": "application/octet-stream",
        "Content-Length": String(info.size),
        "Content-Disposition": disposition,
      },
    });
  } catch (e) {
    await handle?.close().catch(() => undefined);
    return (e as NodeJS.ErrnoException).code === "ENOENT"
      ? error("فایل روی سرور موجود نیست.", 404)
      : error("دریافت فایل انجام نشد.", 500);
  }
}

export async function DELETE(request: Request, context: Context) {
  if (!isSameOriginAdminRequest(request)) return error("دسترسی غیرمجاز.", 403);
  try {
    const file = await findFile(context);
    if (file instanceof Response) return file;
    await removeStoredFile(file.storedName);
    await db.delete(uploads).where(eq(uploads.id, file.id));
    return Response.json({ ok: true }, { headers: PRIVATE_HEADERS });
  } catch {
    return error("حذف فایل انجام نشد.", 500);
  }
}
