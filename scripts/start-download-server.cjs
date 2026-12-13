const { createServer } = require("node:http");
const { createHash, randomBytes } = require("node:crypto");
const { createReadStream } = require("node:fs");
const { open, readFile, readdir, rename, rm, stat, unlink, writeFile } = require("node:fs/promises");
const path = require("node:path");

const [, , portArg = "3001", hostname = "127.0.0.1", dataDirectoryArg] = process.argv;
const port = Number(portArg);
const dataDirectory = path.resolve(dataDirectoryArg || process.cwd());
const uploadsDirectory = path.join(dataDirectory, "uploads");
const publicDownloadsDirectory = path.join(dataDirectory, "public-downloads");
const sharesPath = path.join(uploadsDirectory, "public-shares.json");
const lockPath = path.join(uploadsDirectory, ".public-shares.lock");
const shareNamePattern = /^share-[\da-f-]{36}\.bin$/i;
const activeFiles = new Set();

function reply(res, status, message, html = false) {
  res.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": html ? "text/html; charset=utf-8" : "text/plain; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    "X-Frame-Options": "DENY",
  });
  res.end(message);
}

function landingPage() {
  return `<!doctype html><html lang="fa" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>دریافت فایل | نیکان حساب</title><style>*{box-sizing:border-box}body{margin:0;min-height:100vh;background:linear-gradient(145deg,#f5f9ff,#f8fafc);color:#191c1d;font-family:Tahoma,"Segoe UI",sans-serif;display:grid;place-items:center;padding:24px}.card{width:min(100%,520px);border:1px solid #dce5ee;border-radius:24px;background:#fff;padding:36px;text-align:center;box-shadow:0 18px 54px #18345a12}.mark{width:56px;height:56px;border-radius:16px;background:#0059bb;color:#fff;display:grid;place-items:center;margin:0 auto 18px;font-weight:800;font-size:25px}.brand{color:#0059bb;font-weight:800;font-size:21px}.rule{height:1px;background:#e9eef5;margin:24px 0}.note{font-size:14px;line-height:2;color:#535d6b}.small{font-size:12px;color:#768394;margin-top:18px}</style></head><body><main class="card"><div class="mark">ن</div><div class="brand">نیکان حساب</div><div class="rule"></div><p class="note">این سرویس برای دریافت فایل‌های اشتراک‌گذاری‌شده است.<br>برای دانلود، لینک اختصاصی دریافت‌شده را باز کنید.</p><p class="small">لینک‌های دانلود پس از سه روز منقضی می‌شوند.</p></main></body></html>`;
}

function attachmentHeader(value) {
  const name = Array.from(value.replace(/[\p{Cc}/\\]/gu, "_")).slice(0, 180).join("").trim() || "download";
  const fallback = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

async function withShareLock(operation) {
  let handle;
  for (let attempt = 0; attempt < 600; attempt += 1) {
    try {
      handle = await open(lockPath, "wx", 0o600);
      break;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      try {
        const info = await stat(lockPath);
        if (Date.now() - info.mtimeMs > 60_000) await unlink(lockPath);
      } catch (statError) {
        if (statError.code !== "ENOENT") throw statError;
      }
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  }
  if (!handle) throw new Error("Timed out waiting for share index lock");
  const heartbeat = setInterval(() => { void handle?.utimes(new Date(), new Date()).catch(() => undefined); }, 10_000);
  heartbeat.unref?.();
  try {
    return await operation();
  } finally {
    clearInterval(heartbeat);
    await handle.close().catch(() => undefined);
    await unlink(lockPath).catch(() => undefined);
  }
}

async function cleanupExpired() {
  await withShareLock(async () => {
    const shares = await readFile(sharesPath, "utf8").then(JSON.parse).catch((error) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    if (!Array.isArray(shares)) throw new Error("Invalid public share index");
    const now = Date.now();
    const active = shares.filter((share) => Date.parse(share.expiresAt) > now && shareNamePattern.test(share.storedName));
    if (active.length !== shares.length) {
      const temp = path.join(uploadsDirectory, `.shares-clean-${process.pid}-${randomBytes(6).toString("hex")}.tmp`);
      try {
        await writeFile(temp, JSON.stringify(active), { encoding: "utf8", flag: "wx", mode: 0o600 });
        await rename(temp, sharesPath);
      } catch (error) {
        await unlink(temp).catch(() => undefined);
        throw error;
      }
    }
    const allowed = new Set(active.map((share) => share.storedName));
    const files = await readdir(publicDownloadsDirectory).catch((error) => {
      if (error.code === "ENOENT") return [];
      throw error;
    });
    await Promise.all(files.filter((name) => shareNamePattern.test(name) && !allowed.has(name) && !activeFiles.has(name))
      .map((name) => rm(path.join(publicDownloadsDirectory, name), { force: true })));
  });
}

async function serve(req, res) {
  const url = new URL(req.url || "/", "http://localhost");
  if (url.pathname === "/health") return reply(res, 200, "ok");
  if (req.method !== "GET" && req.method !== "HEAD") return reply(res, 405, "Method not allowed");
  if (url.pathname === "/") return reply(res, 200, landingPage(), true);
  const match = /^\/([A-Za-z0-9_-]{43})\/?$/.exec(url.pathname);
  if (!match) return reply(res, 404, "Not found");

  try {
    const tokenHash = createHash("sha256").update(match[1]).digest("hex");
    const shares = await readFile(sharesPath, "utf8").then(JSON.parse);
    const share = Array.isArray(shares) ? shares.find((item) => item.tokenHash === tokenHash) : undefined;
    if (!share || Date.parse(share.expiresAt) <= Date.now() || !shareNamePattern.test(share.storedName) || typeof share.downloadName !== "string") {
      return reply(res, 404, "لینک پیدا نشد یا اعتبار آن تمام شده است.");
    }
    const filePath = path.join(publicDownloadsDirectory, share.storedName);
    if (path.dirname(filePath) !== publicDownloadsDirectory) return reply(res, 404, "Not found");
    const fileInfo = await stat(filePath);
    if (!fileInfo.isFile()) return reply(res, 404, "Not found");
    res.writeHead(200, {
      "Cache-Control": "private, no-store",
      "Content-Type": "application/octet-stream",
      "Content-Length": String(fileInfo.size),
      "Content-Disposition": attachmentHeader(share.downloadName),
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
    });
    if (req.method === "HEAD") return res.end();
    activeFiles.add(share.storedName);
    const stream = createReadStream(filePath);
    stream.on("error", () => res.destroy());
    stream.on("close", () => activeFiles.delete(share.storedName));
    stream.pipe(res);
  } catch {
    return reply(res, 404, "لینک پیدا نشد یا اعتبار آن تمام شده است.");
  }
}

if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid download server port");
const server = createServer({ requestTimeout: 0, headersTimeout: 60_000 }, (req, res) => {
  void serve(req, res).catch(() => {
    if (!res.headersSent) reply(res, 500, "Download failed");
    else res.destroy();
  });
});
server.setTimeout(180_000, (socket) => socket.destroy());
server.listen(port, hostname, () => console.info(`Public download server listening on ${hostname}:${port}`));
void cleanupExpired().catch(() => console.error("Initial expired-share cleanup failed."));
const cleanupTimer = setInterval(() => { void cleanupExpired().catch(() => console.error("Expired-share cleanup failed.")); }, 60_000);
cleanupTimer.unref();
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => server.close(() => process.exit(0)));
}
