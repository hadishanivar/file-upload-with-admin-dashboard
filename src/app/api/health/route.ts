import { mkdir } from "node:fs/promises";
import { uploadsDirectory } from "@/lib/upload-storage";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await mkdir(uploadsDirectory, { recursive: true, mode: 0o700 });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
