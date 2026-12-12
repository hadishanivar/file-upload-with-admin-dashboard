import { ADMIN_SESSION_COOKIES, isSameOriginAdminRequest, logoutAdmin, PREVIEW_SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  if (!isSameOriginAdminRequest(request)) return NextResponse.json({ ok: false }, { status: 403, headers });

  try {
    await logoutAdmin();
  } catch {
    return NextResponse.json({ ok: false }, { status: 503, headers });
  }

  const response = NextResponse.json({ ok: true }, { headers });
  for (const name of ADMIN_SESSION_COOKIES) {
    response.cookies.set(name, "", { ...sessionCookieOptions(request, name === PREVIEW_SESSION_COOKIE), maxAge: 0 });
  }
  return response;
}
