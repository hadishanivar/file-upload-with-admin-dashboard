const { createServer } = require("node:http");
const { createHash } = require("node:crypto");
const { createReadStream } = require("node:fs");
const { readFile, stat } = require("node:fs/promises");
const path = require("node:path");

const [, , portArg = "3001", hostname = "127.0.0.1", dataDirectoryArg] = process.argv;
const port = Number(portArg);
const uploadsDirectory = path.resolve(dataDirectoryArg || path.join(process.cwd(), "uploads"));
const sharesPath = path.join(uploadsDirectory, "public-shares.json");
const indexPath = path.join(uploadsDirectory, "uploads.json");

function reply(res, status, message) {
  res.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "text/plain; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  res.end(message);
}

function attachmentHeader(value) {
  const name = Array.from(value.replace(/[\p{Cc}/\\]/gu, "_")).slice(0, 180).join("").trim() || "download";
  const fallback = name.replace(/[^\x20-\x7e]|["\\]/g, "_");
  const encoded = encodeURIComponent(name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${fallback}"; filename*=UTF-8''${encoded}`;
}

async function serve(req, res) {
  const url = new URL(req.url || "/", "http://localhost");
  if (url.pathname === "/health") return reply(res, 200, "ok");
  if (req.method !== "GET" && req.method !== "HEAD") return reply(res, 405, "Method not allowed");
  const match = /^\/([A-Za-z0-9_-]{43})\/?$/.exec(url.pathname);
  if (!match) return reply(res, 404, "Not found");

  try {
    const tokenHash = createHash("sha256").update(match[1]).digest("hex");
    const [shares, index] = await Promise.all([
      readFile(sharesPath, "utf8").then(JSON.parse),
      readFile(indexPath, "utf8").then(JSON.parse),
    ]);
    const share = Array.isArray(shares) ? shares.find((item) => item.tokenHash === tokenHash) : undefined;
    if (!share || !Array.isArray(index.uploads) || !index.uploads.some((item) => item.storedName === share.storedName)) {
      return reply(res, 404, "Not found");
    }
    if (!/^nikan-[\da-f-]{36}\.bin$/i.test(share.storedName) || typeof share.downloadName !== "string") {
      return reply(res, 404, "Not found");
    }
    const filePath = path.join(uploadsDirectory, share.storedName);
    if (path.dirname(filePath) !== uploadsDirectory) return reply(res, 404, "Not found");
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
    createReadStream(filePath).on("error", () => res.destroy()).pipe(res);
  } catch {
    return reply(res, 404, "Not found");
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
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => server.close(() => process.exit(0)));
}
