// Telegram webhook on Cloudflare Workers: free DePIN / Subtensor commands, and a paid full report
// sold for Telegram Stars (XTR). Payments are recorded once per telegram_payment_charge_id in KV.
import { decodeText, findToken, loadSnapshot, proReport, riskText, tokenText } from "./data.js";
import { miniAppHtml, privacyHtml, termsHtml } from "./webapp.js";

const DEFAULTS = {
  SNAPSHOT_URL: "https://nguyenhuuthang1206-byte.github.io/solana-depin-pulse/data/latest.json",
  REPORT_PRICE_XTR: "25",
  BLINK_BASE: "https://solana-depin-blinks.pulse-x402-gateway.workers.dev",
  SWAP_HUB_URL: "https://nguyenhuuthang1206-byte.github.io/multichain-swap-hub/",
  MINI_APP_URL: "https://telegram-depin-bot.pulse-x402-gateway.workers.dev/app",
  HOPPAY_URL: "https://hoppay-multihopper.pulse-x402-gateway.workers.dev",
  BOT_USERNAME: "akepo_depin_bot",
  ADSGRAM_BLOCK_ID: "",
};
const PAYLOAD = "depin-report-v1";
const CB_BUY_PRO = "buy_pro";

const HELP = [
  "<b>Solana DePIN &amp; Subtensor bot</b>",
  "/risk — DePIN tokens with the thinnest Solana DEX liquidity",
  "/token SYMBOL — one token: price, liquidity by venue, holders",
  "/decode 7 29 — explain a Bittensor Subtensor error",
  "/pro — full liquidity report for every Solana-native DePIN token (paid in Stars)",
  "/paysupport — help with a payment",
].join("\n");

function api(env, fetcher) {
  return async (method, body) => {
    const res = await fetcher(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.json().catch(() => ({ ok: false }));
  };
}

function parseCommand(text) {
  const m = String(text || "").trim().match(/^\/([a-z_]+)(?:@\w+)?(?:\s+([\s\S]*))?$/i);
  return m ? { cmd: m[1].toLowerCase(), arg: (m[2] || "").trim() } : null;
}

function sendProInvoice(chat, env, call) {
  return call("sendInvoice", {
    chat_id: chat,
    title: "Solana DePIN liquidity report",
    description: "Every Solana-native DePIN token in one message: market cap, DEX liquidity and its share of market cap, top-10 holder share, 7-day move. Built from today's snapshot.",
    payload: PAYLOAD,
    provider_token: "", // Telegram Stars: empty provider token
    currency: "XTR",
    prices: [{ label: "Report", amount: Number(env.REPORT_PRICE_XTR) }],
  });
}

function startKeyboard(env) {
  return {
    inline_keyboard: [
      [{ text: "Open DePIN Scanner (Mini App)", web_app: { url: env.MINI_APP_URL } }],
      [
        { text: "Solana DePIN Blink", url: env.BLINK_BASE },
        { text: `Full Report (${env.REPORT_PRICE_XTR} ⭐)`, callback_data: CB_BUY_PRO },
      ],
      [
        { text: "Private Send (HopPay)", url: env.HOPPAY_URL },
        { text: "EVM Bridge / Swap", url: env.SWAP_HUB_URL },
      ],
    ],
  };
}

function riskKeyboard(env) {
  return {
    inline_keyboard: [
      [{ text: "Open DePIN Scanner (Mini App)", web_app: { url: env.MINI_APP_URL } }],
      [{ text: `Full Report (${env.REPORT_PRICE_XTR} ⭐)`, callback_data: CB_BUY_PRO }],
      [
        { text: "Solana DePIN Blink", url: env.BLINK_BASE },
        { text: "Multi-Chain Swap", url: env.SWAP_HUB_URL },
      ],
    ],
  };
}

function tokenKeyboard(token, env) {
  const sym = encodeURIComponent(token.symbol || token.id || "");
  return {
    inline_keyboard: [
      [{ text: `Swap ${token.symbol} on Solana (Blink)`, url: `${env.BLINK_BASE}/?token=${sym}` }],
      [
        { text: "Multi-Chain Swap", url: env.SWAP_HUB_URL },
        { text: `Full Report (${env.REPORT_PRICE_XTR} ⭐)`, callback_data: CB_BUY_PRO },
      ],
    ],
  };
}

async function handleMessage(msg, env, call, fetcher) {
  const chat = msg.chat.id;
  const isGroup = msg.chat?.type === "group" || msg.chat?.type === "supergroup";
  const send = (text, extra = {}) => call("sendMessage", { chat_id: chat, text, parse_mode: "HTML", disable_web_page_preview: true, ...extra });

  if (msg.successful_payment) {
    const p = msg.successful_payment;
    const key = `charge:${p.telegram_payment_charge_id}`;
    if (await env.PAYMENTS.get(key)) return; // Telegram retried the update: already delivered
    await env.PAYMENTS.put(key, JSON.stringify({ user: msg.from?.id, amount: p.total_amount, currency: p.currency, payload: p.invoice_payload, at: new Date().toISOString() }));
    const snap = await loadSnapshot(env.SNAPSHOT_URL, fetcher);
    await send(proReport(snap));
    return;
  }

  const c = parseCommand(msg.text);
  if (!c) {
    if (isGroup) return; // stay quiet on regular group chatter
    return send("Send /help to see what I can do.");
  }

  switch (c.cmd) {
    case "start": {
      const arg = c.arg.toLowerCase();
      if (arg === "pro" && !isGroup) return sendProInvoice(chat, env, call);
      if (arg === "risk") return send(riskText(await loadSnapshot(env.SNAPSHOT_URL, fetcher)), { reply_markup: riskKeyboard(env) });
      return send(HELP, isGroup ? {} : { reply_markup: startKeyboard(env) });
    }
    case "help":
      return send(HELP, isGroup ? {} : { reply_markup: startKeyboard(env) });
    case "risk":
      return send(riskText(await loadSnapshot(env.SNAPSHOT_URL, fetcher)), { reply_markup: riskKeyboard(env) });
    case "token": {
      if (!c.arg) return send("Send a symbol, e.g. <code>/token GRASS</code>.");
      const snap = await loadSnapshot(env.SNAPSHOT_URL, fetcher);
      const t = findToken(snap, c.arg);
      return t
        ? send(tokenText(t, snap), { reply_markup: tokenKeyboard(t, env) })
        : send("Token not found in the Solana DePIN dataset. Try /risk for the list.");
    }
    case "decode":
      return send(decodeText(c.arg));
    case "pro":
      return sendProInvoice(chat, env, call);
    case "paysupport":
      return send("For any problem with a payment, reply here with the date and the amount in Stars; a refund is issued when the report was not delivered.");
    default:
      if (isGroup) return;
      return send("Unknown command. Send /help.");
  }
}

export function createApp(overrides = {}) {
  const fetcher = overrides.fetcher || fetch;
  return {
    async fetch(request, workerEnv = {}) {
      const env = { ...DEFAULTS, ...workerEnv, ...(overrides.env || {}) };
      const url = new URL(request.url);

      if (url.pathname === "/") return new Response("ok", { headers: { "Content-Type": "text/plain" } });
      if (url.pathname === "/app") {
        return new Response(
          miniAppHtml({
            snapshotUrl: env.SNAPSHOT_URL,
            blinkBase: env.BLINK_BASE,
            swapHubUrl: env.SWAP_HUB_URL,
            hoppayUrl: env.HOPPAY_URL,
            botUsername: env.BOT_USERNAME,
            adsgramBlockId: env.ADSGRAM_BLOCK_ID,
          }),
          { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "public, max-age=300" } },
        );
      }
      if (url.pathname === "/terms") return new Response(termsHtml(), { headers: { "Content-Type": "text/html; charset=utf-8" } });
      if (url.pathname === "/privacy") return new Response(privacyHtml(), { headers: { "Content-Type": "text/html; charset=utf-8" } });
      if (url.pathname !== "/webhook") return new Response("not found", { status: 404 });
      if (request.method !== "POST") return new Response("method not allowed", { status: 405 });
      if (!env.WEBHOOK_SECRET || request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) {
        return new Response("forbidden", { status: 403 });
      }
      if (Number(request.headers.get("content-length") || 0) > 64 * 1024) return new Response("too large", { status: 413 });

      const update = await request.json().catch(() => null);
      if (!update) return new Response("bad request", { status: 400 });
      const call = api(env, fetcher);

      try {
        if (update.pre_checkout_query) {
          // must be answered within 10 s; only the known payload in Stars is accepted
          const q = update.pre_checkout_query;
          const ok = q.currency === "XTR" && q.invoice_payload === PAYLOAD && q.total_amount === Number(env.REPORT_PRICE_XTR);
          await call("answerPreCheckoutQuery", ok
            ? { pre_checkout_query_id: q.id, ok: true }
            : { pre_checkout_query_id: q.id, ok: false, error_message: "This invoice is no longer valid. Send /pro for a new one." });
        } else if (update.callback_query) {
          const cb = update.callback_query;
          await call("answerCallbackQuery", { callback_query_id: cb.id });
          if (cb.data === CB_BUY_PRO && cb.message?.chat?.id) {
            await sendProInvoice(cb.message.chat.id, env, call);
          }
        } else if (update.message) {
          await handleMessage(update.message, env, call, fetcher);
        }
      } catch {
        // answer 200 anyway so Telegram does not retry a message we cannot serve; the user sees a short note
        if (update.message?.chat?.id) {
          await call("sendMessage", { chat_id: update.message.chat.id, text: "Data is temporarily unavailable, please try again in a minute." }).catch(() => {});
        }
      }
      return new Response("ok");
    },
  };
}

export default createApp();
