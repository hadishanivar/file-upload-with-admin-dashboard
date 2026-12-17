import { deleteUpload, getUpload } from "@/lib/upload-index";
import { isAdminAuthenticated, isSameOriginAdminRequest } from "@/lib/auth";
import { downloadError, streamDownload } from "@/lib/download";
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
