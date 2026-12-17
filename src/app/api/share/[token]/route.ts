import { getUploadByShareToken } from "@/lib/upload-index";
import { downloadError, streamDownload } from "@/lib/download";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ token: string }> };

/**
 * Public download link shared from the dashboard. Anyone holding the secret
 * token can download the file; the token is unguessable and is revoked as
 * soon as the file is deleted from the archive.
 */
export async function GET(_request: Request, context: Context) {
  try {
    const { token } = await context.params;
    const record = await getUploadByShareToken(token);
    if (!record) return downloadError("لینک دانلود نامعتبر است یا فایل حذف شده است.", 404);
    return await streamDownload(record);
  } catch {
    return downloadError("دریافت فایل انجام نشد.", 500);
  }
}
