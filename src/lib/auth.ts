import { db } from "@/db";
import { adminCredentials, adminSessions } from "@/db/schema";
import { ADMIN_ACCOUNT_ID, verifyAdminPassword } from "@/lib/admin-password";
import { and, eq, gt, inArray, lte, or } from "drizzle-orm";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "pk_session";
export const PREVIEW_SESSION_COOKIE = "__Host-pk_preview_session";
export const ADMIN_SESSION_COOKIES = [SESSION_COOKIE, PREVIEW_SESSION_COOKIE] as const;
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;

type Credential = { kind: "environment" | "database"; value: string };

async function credential(): Promise<Credential | null> {
  const configured = process.env.ADMIN_PASSWORD;
  if (configured) return { kind: "environment", value: configured };

  const [admin] = await db.select({ value: adminCredentials.verifier }).from(adminCredentials)
    .where(eq(adminCredentials.id, ADMIN_ACCOUNT_ID)).limit(1);
  return admin?.value ? { kind: "database", value: admin.value } : null;
}

// The database never stores the usable session token. Binding the digest to the
// active credential also rejects old sessions when the password is changed.
function sessionHash(token: string, current: Credential) {
  return createHmac("sha256", Buffer.from(token, "base64url"))
    .update("pishkhan/admin/").update(current.kind).update("\0").update(current.value).digest("hex");
}

async function requestTokens() {
  const store = await cookies();
  return ADMIN_SESSION_COOKIES.flatMap((name) => {
    const token = store.get(name)?.value;
    return token && /^[\w-]{43}$/.test(token) ? [token] : [];
  });
}

export async function loginAsAdmin(password: string) {
  const current = await credential();
  if (!current) return { status: "unconfigured" } as const;

  const digest = (value: string) => createHash("sha256").update(value).digest();
  const valid = current.kind === "environment"
    ? timingSafeEqual(digest(password), digest(current.value))
    : await verifyAdminPassword(password, current.value);
  if (!valid) return { status: "incorrect" } as const;

  const token = randomBytes(32).toString("base64url");
  const now = new Date();
  const previous = (await requestTokens()).map((value) => sessionHash(value, current));
  await db.transaction(async (tx) => {
    await tx.delete(adminSessions).where(or(
      lte(adminSessions.expiresAt, now),
      previous.length ? inArray(adminSessions.tokenHash, previous) : undefined,
    ));
    await tx.insert(adminSessions).values({
      tokenHash: sessionHash(token, current),
      expiresAt: new Date(now.getTime() + SESSION_TTL_SECONDS * 1000),
    });
  });
  return { status: "ok", token } as const;
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const tokens = await requestTokens();
  if (!tokens.length) return false;
  const current = await credential();
  if (!current) return false;
  const [session] = await db.select({ tokenHash: adminSessions.tokenHash }).from(adminSessions)
    .where(and(inArray(adminSessions.tokenHash, tokens.map((token) => sessionHash(token, current))),
      gt(adminSessions.expiresAt, new Date()))).limit(1);
  return Boolean(session);
}

export async function logoutAdmin(): Promise<void> {
  const tokens = await requestTokens();
  if (!tokens.length) return;
  const current = await credential();
  if (current) await db.delete(adminSessions).where(inArray(adminSessions.tokenHash, tokens.map((token) => sessionHash(token, current))));
}

export function sessionCookieOptions(request: Request, preview = false) {
  const https = new URL(request.url).protocol === "https:"
    || request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
  return {
    httpOnly: true,
    sameSite: preview ? "none" as const : "lax" as const,
    secure: preview || https || process.env.NODE_ENV === "production",
    partitioned: preview,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

export function isSameOriginAdminRequest(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin") return true;
  if (site && site !== "none") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true; // Optional for non-browser clients.
  try {
    const url = new URL(origin);
    return (url.protocol === "http:" || url.protocol === "https:") && [
      new URL(request.url).host,
      request.headers.get("host"),
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim(),
    ].includes(url.host);
  } catch {
    return false;
  }
}
