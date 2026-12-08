// One-shot setup after the bot exists: reads BOT_TOKEN from a local env file (never printed),
// creates a random webhook secret, stores both as Worker secrets, deploys, and registers the webhook.
// Usage: node scripts/set_webhook.mjs <path-to-env-file> <worker-url>
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";

const [envFile, workerUrl] = process.argv.slice(2);
if (!envFile || !workerUrl) {
  console.error("usage: node scripts/set_webhook.mjs <env-file with BOT_TOKEN=...> <https://worker-url>");
  process.exit(2);
}
const token = (readFileSync(envFile, "utf8").match(/^\s*BOT_TOKEN\s*=\s*"?([^"\r\n]+)"?/m) || [])[1];
if (!token || !/^\d+:[\w-]{30,}$/.test(token)) {
  console.error("BOT_TOKEN missing or malformed in the env file");
  process.exit(2);
}
const secret = randomBytes(24).toString("hex");
const put = (name, value) => execSync(`npx wrangler secret put ${name}`, { input: value, stdio: ["pipe", "ignore", "inherit"] });
put("BOT_TOKEN", token);
put("WEBHOOK_SECRET", secret);
execSync("npx wrangler deploy", { stdio: ["ignore", "ignore", "inherit"] });

const tg = async (method, body) => (await fetch(`https://api.telegram.org/bot${token}/${method}`, {
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
})).json();

const me = await tg("getMe", {});
const hook = await tg("setWebhook", {
  url: `${workerUrl.replace(/\/$/, "")}/webhook`,
  secret_token: secret,
  allowed_updates: ["message", "pre_checkout_query"],
  drop_pending_updates: true,
});
await tg("setMyCommands", { commands: [
  { command: "risk", description: "Thinnest Solana DEX liquidity among DePIN tokens" },
  { command: "token", description: "One token: price, liquidity, holders" },
  { command: "decode", description: "Explain a Bittensor Subtensor error" },
  { command: "pro", description: "Full liquidity report (Stars)" },
  { command: "paysupport", description: "Help with a payment" },
] });
console.log(`bot @${me.result?.username || "?"} · webhook ${hook.ok ? "set" : "FAILED: " + hook.description}`);
