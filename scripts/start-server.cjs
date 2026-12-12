const { createServer } = require("node:http");
const { Console } = require("node:console");
const { createWriteStream, mkdirSync, renameSync, rmSync, statSync } = require("node:fs");
const path = require("node:path");

const projectDir = path.resolve(__dirname, "..");
const [, , portArg = "3000", hostname = "127.0.0.1", directoryArg] = process.argv;
const port = Number(portArg);
let logStream;

function exit(code) {
  if (logStream) logStream.end(() => process.exit(code));
  else process.exit(code);
}

async function run() {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid HTTP port");
  process.chdir(projectDir);
  process.env.NODE_ENV = "production";

  if (directoryArg) {
    const dataDirectory = path.resolve(directoryArg);
    const logs = path.join(dataDirectory, "logs");
    process.env.UPLOAD_DIR = path.join(dataDirectory, "uploads");
    mkdirSync(process.env.UPLOAD_DIR, { recursive: true, mode: 0o700 });
    mkdirSync(logs, { recursive: true, mode: 0o700 });
    const logPath = path.join(logs, "server.log");
    if ((statSync(logPath, { throwIfNoEntry: false })?.size || 0) > 8 * 1024 * 1024) {
      rmSync(`${logPath}.old`, { force: true });
      renameSync(logPath, `${logPath}.old`);
    }
    logStream = createWriteStream(logPath, { flags: "a" });
    await new Promise((resolve, reject) => logStream.once("open", resolve).once("error", reject));
    global.console = new Console({ stdout: logStream, stderr: logStream });
  }

  const next = require("next");
  let handle;
  // Apply an idle socket timeout, not a fixed total upload duration. The P2P
  // or reverse proxy in front can have its own timeout/size settings.
  const server = createServer({ requestTimeout: 0, headersTimeout: 60_000 }, (req, res) => {
    void handle(req, res).catch(() => {
      console.error("[http] Next.js request failed.");
      if (!res.headersSent) { res.statusCode = 500; res.end("Internal server error"); }
      else res.destroy();
    });
  });
  server.setTimeout(180_000, (socket) => socket.destroy());

  const app = next({ dev: false, dir: projectDir, hostname, port, httpServer: server });
  handle = app.getRequestHandler();
  await app.prepare();
  await new Promise((resolve, reject) => server.listen(port, hostname, resolve).once("error", reject));
  console.info(`[${new Date().toISOString()}] Nikan Hesab listening on ${hostname}:${port}`);

  const stop = () => {
    server.close();
    server.closeAllConnections();
    exit(0);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
}

run().catch((error) => {
  console.error("Failed to start the Nikan Hesab server:", error?.message || error);
  exit(1);
});
