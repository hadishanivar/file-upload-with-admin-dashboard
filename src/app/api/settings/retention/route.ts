import { isAdminAuthenticated, isSameOriginAdminRequest } from "@/lib/auth";
import { cleanupExpiredUploads, RETENTION_CHOICES, setRetentionDays, type RetentionDays } from "@/lib/retention";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HEADERS = { "Cache-Control": "private, no-store" };

function error(message: string, status: number) {
  return Response.json({ ok: false, error: message }, { status, headers: HEADERS });
}

export async function PUT(request: Request) {
  if (!(await isAdminAuthenticated())) return error("دسترسی غیرمجاز.", 401);
  if (!isSameOriginAdminRequest(request)) return error("دسترسی غیرمجاز.", 403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return error("درخواست نامعتبر است.", 415);
  }
  if (Number(request.headers.get("content-length")) > 2_048) return error("درخواست نامعتبر است.", 400);

  let body: { retentionDays?: unknown };
  try {
    body = await request.json();
  } catch {
    return error("درخواست نامعتبر است.", 400);
  }

  const raw = body?.retentionDays;
  let value: RetentionDays | undefined;
  if (raw === null) value = null;
  else if (typeof raw === "number" && (RETENTION_CHOICES as readonly number[]).includes(raw)) value = raw as RetentionDays & number;
  if (value === undefined) return error("مدت نگهداری نامعتبر است.", 400);

  try {
    await setRetentionDays(value);
    const deleted = await cleanupExpiredUploads();
    return Response.json({ ok: true, retentionDays: value, deleted }, { headers: HEADERS });
  } catch {
    return error("ذخیرهٔ تنظیم انجام نشد. دوباره تلاش کنید.", 503);
  }
}
