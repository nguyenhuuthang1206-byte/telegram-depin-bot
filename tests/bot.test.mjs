import assert from "node:assert/strict";
import test from "node:test";
import { createApp } from "../src/index.js";
import { decodeText, resetCache } from "../src/data.js";

const SNAP = {
  generated_at: "2026-12-07T09:52:56+00:00",
  solana_share_pct: 19.67,
  solana_depin_market_cap: 1277602979,
  solana_liquidity_usd: 9213423,
  tokens: [
    { id: "render-token", symbol: "RENDER", name: "Render", native: true, sector: "Compute", price: 1.09, market_cap: 608513547, liquidity_usd: 491750, liq_to_mcap: 0.00081, top10_pct: 46.3, change_7d: -15.6, mint: "rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof", dex_liquidity: { "raydium-clmm": 249767, orca: 209375 }, holders: 131866 },
    { id: "grass", symbol: "GRASS", name: "Grass", native: true, sector: "Bandwidth & Data", price: 0.278, market_cap: 204080632, liquidity_usd: 343932, liq_to_mcap: 0.00169, top10_pct: 50.1, change_7d: -21.4 },
    { id: "bless", symbol: "BLESS", name: "Bless", native: true, sector: "Other", price: 0.016, market_cap: 29300000, liquidity_usd: 14300, liq_to_mcap: 0.00049, top10_pct: 71, change_7d: 6.4 },
  ],
};

function kv() {
  const m = new Map();
  return { get: async (k) => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); }, size: () => m.size };
}

function setup() {
  resetCache();
  const calls = [];
  const fetcher = async (url, init = {}) => {
    if (String(url).includes("latest.json")) return new Response(JSON.stringify(SNAP));
    const method = String(url).split("/").pop();
    calls.push({ method, body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ ok: true, result: {} }));
  };
  const PAYMENTS = kv();
  const app = createApp({ fetcher, env: { BOT_TOKEN: "123:abc", WEBHOOK_SECRET: "s3cret", PAYMENTS } });
  const post = (update, secret = "s3cret") => app.fetch(new Request("https://bot.example.com/webhook", {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Telegram-Bot-Api-Secret-Token": secret },
    body: JSON.stringify(update),
  }), {});
  return { calls, post, PAYMENTS };
}

const msg = (text, extra = {}) => ({ update_id: 1, message: { message_id: 1, chat: { id: 42 }, from: { id: 7 }, text, ...extra } });

test("rejects webhook calls without the secret token header", async () => {
  const { post, calls } = setup();
  assert.equal((await post(msg("/start"), "wrong")).status, 403);
  assert.equal(calls.length, 0);
});

test("/start, /risk, /token and /decode answer from the snapshot and the error catalog", async () => {
  const { post, calls } = setup();
  await post(msg("/start"));
  await post(msg("/risk"));
  await post(msg("/token grass"));
  await post(msg("/decode 7 29"));
  await post(msg("/token NOPE"));
  const texts = calls.map((c) => c.body.text);
  assert.match(texts[0], /\/pro/);
  assert.match(texts[1], /1\. <b>BLESS<\/b>/);
  assert.match(texts[2], /Grass \(GRASS\)/);
  assert.match(texts[3], /SettingWeightsTooFast/);
  assert.match(texts[4], /not found/);
  assert.ok(calls.every((c) => c.method === "sendMessage" && c.body.parse_mode === "HTML"));
});

test("/pro sends a Stars invoice: currency XTR and an empty provider token", async () => {
  const { post, calls } = setup();
  await post(msg("/pro"));
  const inv = calls[0];
  assert.equal(inv.method, "sendInvoice");
  assert.equal(inv.body.currency, "XTR");
  assert.equal(inv.body.provider_token, "");
  assert.deepEqual(inv.body.prices, [{ label: "Report", amount: 25 }]);
});

test("pre_checkout_query: accepts the right invoice, rejects a tampered one", async () => {
  const { post, calls } = setup();
  await post({ update_id: 2, pre_checkout_query: { id: "q1", currency: "XTR", total_amount: 25, invoice_payload: "depin-report-v1", from: { id: 7 } } });
  await post({ update_id: 3, pre_checkout_query: { id: "q2", currency: "XTR", total_amount: 1, invoice_payload: "depin-report-v1", from: { id: 7 } } });
  assert.equal(calls[0].method, "answerPreCheckoutQuery");
  assert.equal(calls[0].body.ok, true);
  assert.equal(calls[1].body.ok, false);
});

test("successful_payment delivers the report once, even when Telegram retries the update", async () => {
  const { post, calls, PAYMENTS } = setup();
  const paid = msg(undefined, { successful_payment: { currency: "XTR", total_amount: 25, invoice_payload: "depin-report-v1", telegram_payment_charge_id: "ch_1" } });
  await post(paid);
  await post(paid);
  const reports = calls.filter((c) => c.method === "sendMessage" && /liquidity report/.test(c.body.text));
  assert.equal(reports.length, 1);
  assert.equal(PAYMENTS.size(), 1);
  assert.match(reports[0].body.text, /Top 10 wallets hold ≥ 60%: BLESS/);
});

test("decoder parses Module text and names; unknown input gets a hint", () => {
  assert.match(decodeText("Module { index: 7, error: [29, 0, 0, 0] }"), /SettingWeightsTooFast/);
  assert.match(decodeText("HotKeyNotRegisteredInSubNet"), /HotKeyNotRegisteredInSubNet/);
  assert.match(decodeText(""), /\/decode 7 29/);
});

test("group chats ignore non-command chatter and /token attaches Blink/Swap/Pro buttons", async () => {
  const { post, calls } = setup();
  await post({ update_id: 10, message: { message_id: 10, chat: { id: -1001, type: "supergroup" }, from: { id: 7 }, text: "hello everyone" } });
  assert.equal(calls.length, 0);

  await post({ update_id: 11, message: { message_id: 11, chat: { id: -1001, type: "supergroup" }, from: { id: 7 }, text: "/token@akepo_depin_bot grass" } });
  assert.equal(calls.length, 1);
  const kb = calls[0].body.reply_markup?.inline_keyboard;
  assert.ok(Array.isArray(kb) && kb[0][0].url.includes("?token=GRASS"));

  await post({ update_id: 12, callback_query: { id: "cb1", data: "buy_pro", message: { chat: { id: 42 } } } });
  assert.equal(calls[1].method, "answerCallbackQuery");
  assert.equal(calls[2].method, "sendInvoice");
  assert.equal(calls[2].body.currency, "XTR");
});

test("GET /app, /terms and /privacy serve the Mini App and legal pages", async () => {
  const app = createApp({ env: { ADSGRAM_BLOCK_ID: "65254" } });
  for (const p of ["/app", "/terms", "/privacy"]) {
    const res = await app.fetch(new Request(`https://bot.example.com${p}`), {});
    assert.equal(res.status, 200, `Expected 200 for ${p}`);
    const html = await res.text();
    assert.match(html, /<!doctype html>/i);
    if (p === "/app") {
      assert.match(html, /65254/);
      assert.match(html, /hoppay-multihopper/);
      assert.match(html, /exportCsv/);
      assert.match(html, /\?start=pro/);
    }
  }
});

test("/start pro sends a Stars invoice and /start risk returns the risk summary", async () => {
  const { post, calls } = setup();
  await post(msg("/start pro"));
  await post(msg("/start risk"));
  assert.equal(calls[0].method, "sendInvoice");
  assert.equal(calls[0].body.currency, "XTR");
  assert.equal(calls[1].method, "sendMessage");
  assert.match(calls[1].body.text, /Thinnest Solana DEX liquidity/);
});
