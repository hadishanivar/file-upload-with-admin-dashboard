import { db } from "@/db";
import { uploads } from "@/db/schema";
import { isValidPhone, normalizePhone } from "@/lib/format";
import { activeUploads, createStoredName, removeStoredFile, storedFilePath, uploadsDirectory } from "@/lib/upload-storage";
import busboy from "busboy";
import { createWriteStream } from "node:fs";
import { mkdir } from "node:fs/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_TEXT = 120;
const fieldNames = ["firstName", "lastName", "phone"] as const;
type Field = typeof fieldNames[number];
type Received = { originalName: string; mimeType: string; sizeBytes: number };

function error(message: string, status = 400) {
  return Response.json({ ok: false, error: message }, { status });
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type");
  if (!request.body || !contentType?.toLowerCase().startsWith("multipart/form-data")) {
    return error("درخواست باید شامل فرم بارگذاری فایل باشد.", 415);
  }

  let parser;
  try {
    // Limit form metadata, not the attachment size or MIME type.
    parser = busboy({ headers: { "content-type": contentType }, defParamCharset: "utf8", limits: { files: 1, fields: fieldNames.length, parts: 5, fieldSize: 1024 } });
  } catch {
    return error("بدنهٔ فرم قابل خواندن نیست.");
  }

  try {
    await mkdir(uploadsDirectory, { recursive: true, mode: 0o700 });
  } catch {
    return error("فضای ذخیره‌سازی موقتاً در دسترس نیست.", 503);
  }

  const storedName = createStoredName();
  const fields: Partial<Record<Field, string>> = {};
  const writer = new AbortController();
  let invalid = false;
  let saved = false;
  let storageError = false;
  let storageFull = false;
  let attachment: Promise<Received | null> | undefined;

  function invalidate() { invalid = true; }
  parser.on("filesLimit", invalidate);
  parser.on("fieldsLimit", invalidate);
  parser.on("partsLimit", invalidate);
  parser.on("field", (name, value, info) => {
    if (!fieldNames.includes(name as Field) || info.nameTruncated || info.valueTruncated || Object.hasOwn(fields, name) || value.includes("\0")) {
      invalidate();
      return;
    }
    fields[name as Field] = value.trim().slice(0, MAX_TEXT);
  });
  parser.on("file", (field, stream, info) => {
    if (field !== "file" || !info.filename || attachment) {
      invalidate();
      stream.resume();
      return;
    }
    activeUploads.add(storedName);
    const output = createWriteStream(storedFilePath(storedName), { flags: "wx", mode: 0o600 });
    const originalName = Array.from(info.filename.replace(/[\p{Cc}/\\]/gu, "_")).slice(0, 230).join("").trim() || "file";
    attachment = pipeline(stream, output, { signal: writer.signal })
      .then(() => ({ originalName, mimeType: info.mimeType || "application/octet-stream", sizeBytes: output.bytesWritten }))
      .catch((error: NodeJS.ErrnoException) => {
        if (["ENOSPC", "EDQUOT", "EACCES", "EPERM", "EIO", "EROFS", "ENOENT"].includes(error.code || "")) storageError = true;
        if (error.code === "ENOSPC" || error.code === "EDQUOT") storageFull = true;
        if (!parser.destroyed) parser.destroy(error);
        return null;
      });
  });

  try {
    await pipeline(Readable.fromWeb(request.body as unknown as NodeReadableStream<Uint8Array>), parser, { signal: request.signal });
    const received = await attachment;
    if (invalid) return error("فرم نامعتبر است؛ مشخصات و یک فایل ارسال کنید.");
    const firstName = fields.firstName ?? "";
    const lastName = fields.lastName ?? "";
    const phone = normalizePhone(fields.phone ?? "");
    if (firstName.length < 2) return error("نام را وارد کنید (دست‌کم دو حرف).");
    if (lastName.length < 2) return error("نام خانوادگی را وارد کنید (دست‌کم دو حرف).");
    if (!isValidPhone(phone)) return error("شمارهٔ همراه باید ۱۱ رقمی باشد و با ۰۹ شروع شود.");
    if (!received) return error("فایلی برای بارگذاری انتخاب نشده است.");

    try {
      const [upload] = await db.insert(uploads).values({ firstName, lastName, phone, storedName, ...received })
        .returning({ id: uploads.id, originalName: uploads.originalName, sizeBytes: uploads.sizeBytes });
      saved = true;
      return Response.json({ ok: true, upload }, { status: 201 });
    } catch {
      return error("ثبت فایل در بایگانی انجام نشد. دوباره تلاش کنید.", 503);
    }
  } catch {
    if (storageFull) return error("فضای ذخیره‌سازی سرور کافی نیست.", 507);
    if (storageError) return error("ذخیرهٔ فایل روی سرور انجام نشد.", 503);
    return error("ارسال فایل کامل نشد. دوباره تلاش کنید.");
  } finally {
    writer.abort();
    if (attachment) await attachment;
    activeUploads.delete(storedName);
    if (attachment && !saved) {
      await removeStoredFile(storedName).catch(() => console.warn("[upload] Cleanup of a partial upload will be retried."));
    }
  }
}
