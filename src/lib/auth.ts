import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const SESSION_COOKIE = "pk_session";
export const PREVIEW_SESSION_COOKIE = "__Host-pk_preview_session";
export const ADMIN_SESSION_COOKIES = [SESSION_COOKIE, PREVIEW_SESSION_COOKIE] as const;
const SESSION_TTL_SECONDS = 7 * 24 * 60 * 60;
export const MAX_PASSWORD_BYTES = 1024;

type LoginResult = { status: "ok"; token: string } | { status: "incorrect" } | { status: "unconfigured" };

function configuredPassword(): string | null {
  const password = process.env.ADMIN_PASSWORD;
  return password && Buffer.byteLength(password) <= MAX_PASSWORD_BYTES ? password : null;
}

function sign(value: string, password: string): Buffer {
  return createHmac("sha256", password).update("nikanhesab/admin-session/v1\0").update(value).digest();
}

function createSession(password: string): string {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS;
  const payload = `${randomBytes(32).toString("base64url")}.${expiresAt}`;
  return `${payload}.${sign(payload, password).toString("base64url")}`;
}

function verifySession(value: string | undefined, password: string): boolean {
  if (!value) return false;
  const match = /^([\w-]{43}\.\d{10})\.([\w-]{43})$/.exec(value);
  if (!match) return false;
  const [, payload, signature] = match;
  const expiry = Number(payload.slice(payload.lastIndexOf(".") + 1));
  if (!Number.isSafeInteger(expiry) || expiry <= Math.floor(Date.now() / 1000)) return false;
  const actual = Buffer.from(signature, "base64url");
  const expected = sign(payload, password);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function requestTokens() {
  const store = await cookies();
  return ADMIN_SESSION_COOKIES.flatMap((name) => {
    const token = store.get(name)?.value;
    return token ? [token] : [];
  });
}

export async function loginAsAdmin(password: string): Promise<LoginResult> {
  const configured = configuredPassword();
  if (!configured) return { status: "unconfigured" };
  const valid = timingSafeEqual(
    createHmac("sha256", "nikanhesab/password-check").update(password).digest(),
    createHmac("sha256", "nikanhesab/password-check").update(configured).digest(),
  );
  if (!valid) return { status: "incorrect" };
  return { status: "ok", token: createSession(configured) };
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const configured = configuredPassword();
  if (!configured) return false;
  const tokens = await requestTokens();
  return tokens.some((token) => verifySession(token, configured));
}

export async function logoutAdmin(): Promise<void> {
  // Sessions are stateless and expire after seven days; clearing the browser cookie logs out.
}

export function sessionCookieOptions(request: Request, preview = false) {
  const https = new URL(request.url).protocol === "https:"
    || request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() === "https";
  const allowInsecureHttp = process.env.ALLOW_INSECURE_HTTP === "true";
  return {
    httpOnly: true,
    sameSite: preview ? "none" as const : "lax" as const,
    secure: preview || https || (process.env.NODE_ENV === "production" && !allowInsecureHttp),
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
