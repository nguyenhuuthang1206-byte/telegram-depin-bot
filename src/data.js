// Read-only data the bot answers from: the daily Solana DePIN snapshot and the Subtensor error catalog.
import subtensor from "./data/subtensor-errors.json" with { type: "json" };

const CACHE_MS = 10 * 60 * 1000;
let cache = { at: 0, url: "", data: null };

export function resetCache() {
  cache = { at: 0, url: "", data: null };
}

export async function loadSnapshot(url, fetcher = fetch) {
  if (cache.data && cache.url === url && Date.now() - cache.at < CACHE_MS) return cache.data;
  try {
    const res = await fetcher(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (!Array.isArray(data.tokens)) throw new Error("no tokens");
    cache = { at: Date.now(), url, data };
    return data;
  } catch (e) {
    if (cache.data) return cache.data;
    throw e;
  }
}

export const usd = (v) => {
  if (typeof v !== "number" || !Number.isFinite(v)) return "n/a";
  if (v >= 1e9) return `$${(v / 1e9).toFixed(2)}B`;
  if (v >= 1e6) return `$${(v / 1e6).toFixed(1)}M`;
  if (v >= 1e3) return `$${(v / 1e3).toFixed(0)}K`;
  return `$${v < 1 ? v.toFixed(4) : v.toFixed(2)}`;
};
const pct = (v, d = 2) => (typeof v === "number" ? `${v > 0 ? "+" : ""}${v.toFixed(d)}%` : "n/a");
const ratio = (v) => (typeof v === "number" ? `${(v * 100).toFixed(2)}%` : "n/a");
export const esc = (s) => String(s ?? "").replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

export function thinList(snap, { limit = 5, minCap = 10e6 } = {}) {
  return snap.tokens
    .filter((t) => t.native && typeof t.liq_to_mcap === "number" && (t.market_cap || 0) >= minCap)
    .sort((a, b) => a.liq_to_mcap - b.liq_to_mcap)
    .slice(0, limit);
}

export function riskText(snap) {
  const rows = thinList(snap).map((t, i) => `${i + 1}. <b>${esc(t.symbol)}</b> — liq/mcap ${ratio(t.liq_to_mcap)}, mcap ${usd(t.market_cap)}, top 10 ${typeof t.top10_pct === "number" ? t.top10_pct.toFixed(1) + "%" : "n/a"}`);
  return [
    `<b>Thinnest Solana DEX liquidity</b> (native DePIN, market cap ≥ $10M)`,
    ...rows,
    ``,
    `Solana-native share of DePIN market cap: <b>${typeof snap.solana_share_pct === "number" ? snap.solana_share_pct.toFixed(1) : "n/a"}%</b>.`,
    `<i>Snapshot ${esc(String(snap.generated_at || "").slice(0, 16).replace("T", " "))} UTC. /token SYMBOL for one token, /pro for the full report.</i>`,
  ].join("\n");
}

export function findToken(snap, q) {
  const s = String(q || "").trim().toLowerCase().slice(0, 64);
  if (!s) return null;
  return snap.tokens.find((t) => [t.symbol, t.id, t.name, t.mint].some((v) => String(v || "").toLowerCase() === s))
    || snap.tokens.find((t) => String(t.name || "").toLowerCase().includes(s)) || null;
}

export function tokenText(t, snap) {
  const venues = Object.entries(t.dex_liquidity || {}).sort((a, b) => b[1] - a[1]).slice(0, 3)
    .map(([k, v]) => `${esc(k)} ${usd(v)}`).join(", ");
  return [
    `<b>${esc(t.name)} (${esc(t.symbol)})</b> · ${esc(t.sector || "DePIN")} · ${t.native ? "Solana-native" : "bridged to Solana"}`,
    `Price ${usd(t.price)} · 24h ${pct(t.change_24h)} · 7d ${pct(t.change_7d)} · 30d ${pct(t.change_30d)}`,
    `Market cap ${usd(t.market_cap)} · FDV ${usd(t.fdv)}`,
    `Solana DEX liquidity ${usd(t.liquidity_usd)} (${ratio(t.liq_to_mcap)} of mcap)${venues ? `\nTop venues: ${venues}` : ""}`,
    typeof t.holders === "number" ? `Holders ${t.holders.toLocaleString("en-US")} · top 10 hold ${typeof t.top10_pct === "number" ? t.top10_pct.toFixed(1) + "%" : "n/a"}` : "",
    t.mint ? `Mint <code>${esc(t.mint)}</code>` : "",
    `<i>Snapshot ${esc(String(snap.generated_at || "").slice(0, 10))}. Not financial advice.</i>`,
  ].filter(Boolean).join("\n");
}

export function proReport(snap) {
  const native = snap.tokens.filter((t) => t.native && typeof t.market_cap === "number").sort((a, b) => b.market_cap - a.market_cap);
  const lines = native.map((t) =>
    `<b>${esc(t.symbol)}</b> ${usd(t.market_cap)} | liq ${usd(t.liquidity_usd)} (${ratio(t.liq_to_mcap)}) | top10 ${typeof t.top10_pct === "number" ? t.top10_pct.toFixed(0) + "%" : "n/a"} | 7d ${pct(t.change_7d, 1)}`);
  const conc = native.filter((t) => typeof t.top10_pct === "number" && t.top10_pct >= 60).map((t) => esc(t.symbol));
  const best = native.filter((t) => typeof t.change_7d === "number").sort((a, b) => b.change_7d - a.change_7d)[0];
  const worst = native.filter((t) => typeof t.change_7d === "number").sort((a, b) => a.change_7d - b.change_7d)[0];
  return [
    `<b>Solana DePIN liquidity report</b> — ${esc(String(snap.generated_at || "").slice(0, 10))}`,
    `Solana DePIN market cap ${usd(snap.solana_depin_market_cap)} (${typeof snap.solana_share_pct === "number" ? snap.solana_share_pct.toFixed(1) : "n/a"}% of all DePIN), Solana DEX liquidity ${usd(snap.solana_liquidity_usd)}.`,
    best && worst ? `Best 7d: ${esc(best.symbol)} ${pct(best.change_7d, 1)} · worst 7d: ${esc(worst.symbol)} ${pct(worst.change_7d, 1)}` : "",
    conc.length ? `Top 10 wallets hold ≥ 60%: ${conc.join(", ")}` : "",
    ``,
    ...lines,
    ``,
    `<i>Market data: CoinGecko; liquidity and holders: onchain. Not financial advice.</i>`,
  ].filter((x) => x !== "").join("\n");
}

const FLAT = [];
for (const [pallet, p] of Object.entries(subtensor.pallets || {})) {
  for (const e of p.errors || []) FLAT.push({ pallet, pi: p.index, ei: e.index, name: e.name, docs: e.docs || "" });
}

export function decodeText(arg) {
  const q = String(arg || "").trim().slice(0, 200);
  if (!q) return "Send <code>/decode 7 29</code>, <code>/decode SettingWeightsTooFast</code> or paste the <code>Module { index: 7, error: [29, 0, 0, 0] }</code> text.";
  const m = q.match(/index\s*[:=]\s*(\d+).*?error\s*[:=]\s*\[?\s*(\d+)/i) || q.match(/^(\d+)\s*[:\s,]\s*(\d+)$/);
  let hits;
  if (m) hits = FLAT.filter((e) => e.pi === Number(m[1]) && e.ei === Number(m[2]));
  else {
    const s = q.toLowerCase();
    hits = FLAT.filter((e) => e.name.toLowerCase().includes(s)).slice(0, 5);
  }
  if (!hits.length) return `No Subtensor error matches <code>${esc(q)}</code> (runtime ${subtensor.spec_version}).`;
  return hits.map((e) => `<b>${esc(e.name)}</b> — ${esc(e.pallet)} (${e.pi}:${e.ei})\n${esc(e.docs) || "No description in the runtime metadata."}`).join("\n\n")
    + `\n<i>Runtime ${subtensor.spec_version}.</i>`;
}
