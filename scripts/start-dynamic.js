const net = require("net");
const { spawn } = require("child_process");

function isPortFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once("error", () => resolve(false));
    srv.once("listening", () => {
      srv.close(() => resolve(true));
    });
    srv.listen(port);
  });
}

async function findAvailablePort(startPort) {
  let port = startPort;
  while (port < startPort + 100) {
    if (await isPortFree(port)) return port;
    port += 1;
  }
  throw new Error("No available port found");
}

(async () => {
  const isProd = process.argv.includes("--prod");
  const requested = Number(process.env.PORT) || 3000;
  const port = await findAvailablePort(requested);
  const url = `http://localhost:${port}`;

  console.log(`\n[Telegram Portal] Starting ${isProd ? "production" : "dev"} server on ${url}\n`);

  const nextCmd = process.platform === "win32" ? "npx.cmd" : "npx";
  const nextArgs = ["next", isProd ? "start" : "dev", "-p", String(port)];

  const child = spawn(nextCmd, nextArgs, {
    stdio: "inherit",
    env: {
      ...process.env,
      PORT: String(port),
      NEXT_PUBLIC_APP_URL: process.env.NEXT_PUBLIC_APP_URL || url,
    },
  });

  child.on("exit", (code) => process.exit(code ?? 0));
})();

