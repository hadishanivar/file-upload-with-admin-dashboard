import { deleteUpload, getUpload, setUploadRetention } from "@/lib/upload-index";
import { isAdminAuthenticated, isSameOriginAdminRequest } from "@/lib/auth";
import { downloadError, streamDownload } from "@/lib/download";
import { cleanupExpiredUploads, RETENTION_CHOICES } from "@/lib/retention";
import { removeStoredFile } from "@/lib/upload-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

async function findFile({ params }: Context) {
  if (!(await isAdminAuthenticated())) return downloadError("دسترسی غیرمجاز.", 401);

  const { id } = await params;
  const recordId = Number(id);
  if (!/^\d+$/.test(id) || !Number.isInteger(recordId) || recordId <= 0 || recordId > 2_147_483_647) {
    return downloadError("شناسهٔ فایل نامعتبر است.", 400);
  }

  const record = await getUpload(recordId);
  return record ?? downloadError("فایل پیدا نشد.", 404);
}

export async function GET(_request: Request, context: Context) {
  try {
    const file = await findFile(context);
    if (file instanceof Response) return file;
    return await streamDownload(file);
  } catch {
    return downloadError("دریافت فایل انجام نشد.", 500);
  }
}

export async function PUT(request: Request, context: Context) {
  if (!isSameOriginAdminRequest(request)) return downloadError("دسترسی غیرمجاز.", 403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return downloadError("درخواست نامعتبر است.", 415);
  }
  if (Number(request.headers.get("content-length")) > 2_048) return downloadError("درخواست نامعتبر است.", 400);

  try {
    const file = await findFile(context);
    if (file instanceof Response) return file;

    let body: { retentionDays?: unknown };
    try {
      body = await request.json();
    } catch {
      return downloadError("درخواست نامعتبر است.", 400);
    }
    const raw = body?.retentionDays;
    let value: 1 | 3 | 7 | null | "default" | undefined;
    if (raw === "default") value = "default";
    else if (raw === null) value = null;
    else if (typeof raw === "number" && (RETENTION_CHOICES as readonly number[]).includes(raw)) value = raw as 1 | 3 | 7;
    if (value === undefined) return downloadError("مدت انقضا نامعتبر است.", 400);

    const updated = await setUploadRetention(file.id, value);
    if (!updated) return downloadError("فایل پیدا نشد.", 404);
    const deleted = await cleanupExpiredUploads();
    return Response.json({ ok: true, deleted }, { headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return downloadError("ذخیرهٔ انقضای فایل انجام نشد.", 500);
  }
}

export async function DELETE(request: Request, context: Context) {
  if (!isSameOriginAdminRequest(request)) return downloadError("دسترسی غیرمجاز.", 403);
  try {
    const file = await findFile(context);
    if (file instanceof Response) return file;
    await deleteUpload(file.id);
    await removeStoredFile(file.storedName);
    return Response.json({ ok: true }, { headers: { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return downloadError("حذف فایل انجام نشد.", 500);
  }
}
