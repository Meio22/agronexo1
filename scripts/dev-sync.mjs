// Abre o preview local e baixa as mudanças do GitHub automaticamente.
// Uso: npm run dev:sync
import { spawn, execFile, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { promisify } from "node:util";

const INTERVAL_MS = Number(process.env.SYNC_INTERVAL_MS) || 10_000;
const run = promisify(execFile);
const git = async (...args) =>
  (await run("git", args, { env: { ...process.env, GIT_TERMINAL_PROMPT: "0" }, timeout: 60_000 })).stdout.trim();
const log = (msg) => console.log(`[sync ${new Date().toLocaleTimeString("pt-BR")}] ${msg}`);

let vite;
let closing = false;
let lastError = "";

let args = process.argv.slice(2);
let falls = [];

const startVite = () => {
  const child = spawn(process.execPath, ["node_modules/vite/bin/vite.js", ...args], { stdio: "inherit" });
  // O navegador abre só na primeira vez, não a cada religada.
  args = args.filter((a) => a !== "--open");
  vite = child;
  child.on("exit", (code) => {
    // Só age se o Vite parou sozinho, não durante uma reinstalação ou no Ctrl + C.
    if (vite !== child || closing) return;
    falls = [...falls.filter((t) => Date.now() - t < 60_000), Date.now()];
    if (falls.length > 3) {
      log("O sistema parou várias vezes seguidas. Veja o erro acima.");
      process.exit(code || 1);
    }
    log("O sistema parou. Religando em 3 segundos...");
    setTimeout(() => { if (vite === child && !closing) startVite(); }, 3000);
  });
};

const stopVite = () =>
  new Promise((resolve) => {
    const child = vite;
    vite = undefined;
    if (!child || child.exitCode !== null) return resolve();
    child.once("exit", resolve);
    child.kill();
  });

const install = () => {
  const result = spawnSync("npm ci --no-audit --no-fund", { stdio: "inherit", shell: true });
  if (result.status !== 0) log("A instalação falhou. Pare com Ctrl + C e rode: npm ci");
};

// Quem baixou as mudanças por fora (git pull) pode estar com as dependências antigas.
const depsMissing = () => {
  const json = (file) => JSON.parse(readFileSync(file, "utf8"));
  try {
    const { dependencies, devDependencies } = json("package.json");
    const { packages } = json("package-lock.json");
    return Object.keys({ ...dependencies, ...devDependencies }).some(
      (name) => json(`node_modules/${name}/package.json`).version !== packages[`node_modules/${name}`].version,
    );
  } catch {
    return true;
  }
};

const sync = async () => {
  try {
    const before = await git("rev-parse", "HEAD");
    await git("pull", "--ff-only", "--quiet");
    const after = await git("rev-parse", "HEAD");
    if (lastError) log("Conexão com o GitHub normalizada.");
    lastError = "";
    if (before === after) return;

    log(`Mudanças baixadas: ${await git("log", "-1", "--format=%s")}`);
    const changed = (await git("diff", "--name-only", before, after)).split("\n");
    if (changed.includes("package.json") || changed.includes("package-lock.json")) {
      log("As dependências mudaram. Reinstalando...");
      await stopVite();
      install();
      startVite();
    }
  } catch (error) {
    const message = (error.stderr || error.message).trim();
    // Mostra cada erro uma vez só, sem repetir a cada tentativa.
    if (message !== lastError) log(`Não consegui baixar as mudanças; vou tentar de novo.\n${message}`);
    lastError = message;
  }
};

const shutdown = () => {
  closing = true;
  vite?.kill();
  process.exit(0);
};
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

if (depsMissing()) {
  log("Faltam dependências. Instalando, pode levar alguns minutos...");
  install();
}
startVite();
log(`Verificando o GitHub a cada ${INTERVAL_MS / 1000} segundos. Para encerrar: Ctrl + C`);
while (!closing) {
  await sync();
  await new Promise((resolve) => setTimeout(resolve, INTERVAL_MS));
}
