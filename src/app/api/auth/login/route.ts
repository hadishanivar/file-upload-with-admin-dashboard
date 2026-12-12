import { MAX_PASSWORD_BYTES } from "@/lib/admin-password";
import { isSameOriginAdminRequest, loginAsAdmin, PREVIEW_SESSION_COOKIE, SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "no-store" };

function error(message: string, status: number) {
  return NextResponse.json({ ok: false, error: message }, { status, headers });
}

export async function POST(request: Request) {
  if (!isSameOriginAdminRequest(request)) return error("درخواست ورود از این آدرس پذیرفته نمی‌شود.", 403);
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return error("درخواست نامعتبر است.", 415);
  }
  if (Number(request.headers.get("content-length")) > 12_288) return error("رمز عبور بیش از حد طولانی است.", 400);

  let body: { password?: unknown; embedded?: unknown } | null;
  try {
    body = await request.json();
  } catch {
    return error("درخواست نامعتبر است.", 400);
  }
  const password = typeof body?.password === "string" ? body.password : "";
  if (!password) return error("رمز عبور را وارد کنید.", 400);
  if (Buffer.byteLength(password) > MAX_PASSWORD_BYTES) return error("رمز عبور بیش از حد طولانی است.", 400);

  try {
    const outcome = await loginAsAdmin(password);
    if (outcome.status === "incorrect") return error("رمز عبور نادرست است.", 401);
    if (outcome.status === "unconfigured") return error("ورود مدیریت هنوز تنظیم نشده است.", 503);

    // In the sandbox's cross-site preview, use a cookie scoped to that frame's
    // top-level site. The public deployment otherwise keeps its Lax cookie.
    const preview = body?.embedded === true && Boolean(process.env.E2B_SANDBOX_ID);
    const response = NextResponse.json({ ok: true }, { headers });
    response.cookies.set(preview ? PREVIEW_SESSION_COOKIE : SESSION_COOKIE, outcome.token, sessionCookieOptions(request, preview));
    return response;
  } catch {
    return error("سرویس ورود موقتاً در دسترس نیست. دوباره تلاش کنید.", 503);
  }
}
