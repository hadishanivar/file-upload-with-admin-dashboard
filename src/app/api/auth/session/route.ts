import { isAdminAuthenticated, isSameOriginAdminRequest } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  if (!isSameOriginAdminRequest(request)) return Response.json({ ok: false }, { status: 403, headers });
  try {
    const ok = await isAdminAuthenticated();
    return Response.json({ ok }, { status: ok ? 200 : 401, headers });
  } catch {
    return Response.json({ ok: false }, { status: 503, headers });
  }
}
