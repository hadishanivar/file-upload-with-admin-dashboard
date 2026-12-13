import { isSameOriginAdminRequest, isAdminAuthenticated } from "@/lib/auth";
import { getUpload } from "@/lib/upload-index";
import { createPublicShare } from "@/lib/public-shares";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const headers = { "Cache-Control": "private, no-store" };

function cleanDownloadName(value: string) {
  return Array.from(value.replace(/[\p{Cc}/\\]/gu, "_")).slice(0, 180).join("").trim();
}

function publicDownloadBase(request: Request) {
  const configured = process.env.PUBLIC_DOWNLOAD_BASE_URL?.trim();
  if (configured) {
    const base = new URL(configured);
    if (!/^https?:$/.test(base.protocol) || base.username || base.password) throw new Error("Invalid public download base URL");
    base.pathname = "/";
    base.search = "";
    base.hash = "";
    return base;
  }
  const forwardedHost = request.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  const host = forwardedHost || request.headers.get("host");
  if (!host) throw new Error("Request host is missing");
  const protocol = request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim()
    || new URL(request.url).protocol.slice(0, -1);
  const base = new URL(`${protocol}://${host}`);
  base.port = "3001";
  base.pathname = "/";
  return base;
}

export async function POST(request: Request) {
  if (!isSameOriginAdminRequest(request)) return NextResponse.json({ ok: false, error: "درخواست نامعتبر است." }, { status: 403, headers });
  if (!(await isAdminAuthenticated())) return NextResponse.json({ ok: false, error: "دسترسی غیرمجاز." }, { status: 401, headers });
  if (Number(request.headers.get("content-length")) > 16_384) {
    return NextResponse.json({ ok: false, error: "درخواست بیش از حد بزرگ است." }, { status: 413, headers });
  }
  if (request.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !== "application/json") {
    return NextResponse.json({ ok: false, error: "درخواست نامعتبر است." }, { status: 415, headers });
  }

  try {
    const body: unknown = await request.json();
    if (!body || typeof body !== "object") return NextResponse.json({ ok: false, error: "اطلاعات فایل نامعتبر است." }, { status: 400, headers });
    const fileId = Number((body as { fileId?: unknown }).fileId);
    const downloadName = cleanDownloadName(typeof (body as { downloadName?: unknown }).downloadName === "string" ? (body as { downloadName: string }).downloadName : "");
    if (!Number.isSafeInteger(fileId) || fileId <= 0 || !downloadName) {
      return NextResponse.json({ ok: false, error: "شناسه یا نام فایل نامعتبر است." }, { status: 400, headers });
    }

    const upload = await getUpload(fileId);
    if (!upload) return NextResponse.json({ ok: false, error: "فایل پیدا نشد." }, { status: 404, headers });
    const createdAt = new Date();
    const expiresAt = new Date(createdAt.getTime() + 3 * 24 * 60 * 60 * 1000);
    const token = await createPublicShare({
      sourceName: upload.storedName,
      downloadName,
      createdAt: createdAt.toISOString(),
      expiresAt: expiresAt.toISOString(),
    });
    const url = new URL(encodeURIComponent(token), publicDownloadBase(request));
    return NextResponse.json({ ok: true, url: url.toString(), expiresAt: expiresAt.toISOString() }, { headers });
  } catch {
    return NextResponse.json({ ok: false, error: "ساخت لینک دانلود انجام نشد." }, { status: 500, headers });
  }
}
