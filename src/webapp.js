// Lightweight Telegram Mini App HTML + Terms/Privacy pages served directly from the Worker.
// Includes optional Adsgram rewarded-ad hook (USDT/TON payouts) to unlock the full liquidity table.

function escAttr(s) {
  return String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

export function miniAppHtml({ snapshotUrl, blinkBase, swapHubUrl, adsgramBlockId = "" }) {
  const cfg = JSON.stringify({ snapshotUrl, blinkBase, swapHubUrl, adsgramBlockId });
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no" />
  <title>Solana DePIN Liquidity Scanner</title>
  <script src="https://telegram.org/js/telegram-web-app.js"></script>
  <script src="https://sad.adsgram.ai/js/sad.min.js" async></script>
  <style>
    :root {
      --bg: var(--tg-theme-bg-color, #0b0f15);
      --card: var(--tg-theme-secondary-bg-color, #131922);
      --ink: var(--tg-theme-text-color, #f1f5f9);
      --muted: var(--tg-theme-hint-color, #94a3b8);
      --btn: var(--tg-theme-button-color, #14f195);
      --btn-ink: var(--tg-theme-button-text-color, #061018);
      --line: rgba(148,163,184,.18);
      --warn: #f87171;
      --ok: #4ade80;
    }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 14px; background: var(--bg); color: var(--ink); font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    .sub { color: var(--muted); font-size: 12px; margin: 0 0 12px; }
    .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px; }
    .kpi { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 10px 8px; text-align: center; }
    .kpi span { display: block; font-size: 11px; color: var(--muted); }
    .kpi b { font-size: 15px; }
    .search { width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--card); color: var(--ink); margin-bottom: 10px; font-size: 14px; }
    .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; }
    .btn { display: inline-flex; align-items: center; justify-content: center; padding: 10px; border-radius: 10px; border: 0; font-weight: 600; font-size: 13px; cursor: pointer; text-decoration: none; }
    .btn-primary { background: var(--btn); color: var(--btn-ink); }
    .btn-ghost { background: var(--card); color: var(--ink); border: 1px solid var(--line); }
    .unlock { width: 100%; margin-bottom: 12px; background: linear-gradient(90deg, #9945ff, #14f195); color: #051014; }
    .list { display: grid; gap: 8px; }
    .row { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .sym { font-weight: 700; font-size: 14px; }
    .meta { font-size: 12px; color: var(--muted); }
    .thin { color: var(--warn); font-weight: 600; }
    .good { color: var(--ok); font-weight: 600; }
    .swap-link { padding: 6px 10px; border-radius: 8px; background: rgba(20,241,149,.14); color: #14f195; text-decoration: none; font-size: 12px; font-weight: 600; white-space: nowrap; }
    footer { margin-top: 16px; text-align: center; font-size: 11px; color: var(--muted); }
    footer a { color: var(--muted); margin: 0 6px; }
  </style>
</head>
<body>
  <h1>Solana DePIN Liquidity Risk</h1>
  <p class="sub" id="updated">Loading daily on-chain snapshot…</p>
  <div class="kpis">
    <div class="kpi"><span>DePIN Mcap</span><b id="k-mcap">—</b></div>
    <div class="kpi"><span>DEX Liquidity</span><b id="k-liq">—</b></div>
    <div class="kpi"><span>Solana Share</span><b id="k-share">—</b></div>
  </div>
  <input class="search" id="q" type="search" placeholder="Search token (RENDER, GRASS, HNT, BLESS)..." />
  <button class="btn unlock" id="unlock-btn" type="button">Unlock Full Table (Free Rewarded Ad)</button>
  <div class="actions">
    <a class="btn btn-primary" id="blink-btn" target="_blank" rel="noreferrer">Solana Swap (Blink)</a>
    <a class="btn btn-ghost" id="hub-btn" target="_blank" rel="noreferrer">EVM Bridge / Swap</a>
  </div>
  <div class="list" id="list"></div>
  <footer>
    Not financial advice · <a href="https://hoppay-multihopper.pulse-x402-gateway.workers.dev" target="_blank" rel="noreferrer">HopPay Private Send</a> · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a>
  </footer>
  <script>
    const CFG = ${cfg};
    const tg = window.Telegram?.WebApp;
    if (tg) { tg.ready(); tg.expand(); }
    document.getElementById("blink-btn").href = CFG.blinkBase;
    document.getElementById("hub-btn").href = CFG.swapHubUrl;

    const fmtUsd = (v) => v >= 1e9 ? "$" + (v/1e9).toFixed(2) + "B" : v >= 1e6 ? "$" + (v/1e6).toFixed(1) + "M" : v >= 1e3 ? "$" + (v/1e3).toFixed(1) + "K" : "$" + (v||0).toFixed(0);
    let tokens = [];
    let unlocked = false;

    function render() {
      const q = document.getElementById("q").value.trim().toLowerCase();
      const filtered = tokens.filter((t) => !q || (t.symbol||"").toLowerCase().includes(q) || (t.name||"").toLowerCase().includes(q));
      const shown = unlocked || q ? filtered : filtered.slice(0, 8);
      document.getElementById("list").innerHTML = shown.map((t) => {
        const ratio = typeof t.liq_to_mcap === "number" ? (t.liq_to_mcap * 100).toFixed(2) + "%" : "n/a";
        const cls = (t.liq_to_mcap || 0) < 0.005 ? "thin" : "good";
        const top10 = typeof t.top10_pct === "number" ? " · Top10 " + t.top10_pct.toFixed(0) + "%" : "";
        const swapUrl = CFG.blinkBase + "/?token=" + encodeURIComponent(t.symbol || "");
        return '<div class="row"><div><div class="sym">' + t.symbol + ' <span class="meta">(' + (t.sector || "DePIN") + ')</span></div>' +
          '<div class="meta">Mcap ' + fmtUsd(t.market_cap) + ' · Liq ' + fmtUsd(t.liquidity_usd) + ' (<span class="' + cls + '">' + ratio + '</span>)' + top10 + '</div></div>' +
          '<a class="swap-link" href="' + swapUrl + '" target="_blank" rel="noreferrer">Swap</a></div>';
      }).join("") || '<p class="sub">No matching token.</p>';
    }

    document.getElementById("q").addEventListener("input", render);
    document.getElementById("unlock-btn").addEventListener("click", async () => {
      if (unlocked) return;
      if (CFG.adsgramBlockId && window.Adsgram) {
        try {
          const ctrl = window.Adsgram.init({ blockId: String(CFG.adsgramBlockId) });
          await ctrl.show();
          unlocked = true;
          document.getElementById("unlock-btn").textContent = "Full Table Unlocked (" + tokens.length + " tokens)";
          render();
          return;
        } catch (e) {
          alert("Ad skipped or unavailable. You can also send /pro in the bot for the full report.");
          return;
        }
      }
      unlocked = true;
      document.getElementById("unlock-btn").textContent = "Showing All " + tokens.length + " Tokens (Send /pro for full export)";
      render();
    });

    fetch(CFG.snapshotUrl).then((r) => r.json()).then((d) => {
      document.getElementById("updated").textContent = "Snapshot: " + String(d.generated_at || "").slice(0, 16).replace("T", " ") + " UTC";
      document.getElementById("k-mcap").textContent = fmtUsd(d.solana_depin_market_cap || 0);
      document.getElementById("k-liq").textContent = fmtUsd(d.solana_liquidity_usd || 0);
      document.getElementById("k-share").textContent = (d.solana_share_pct || 0).toFixed(1) + "%";
      tokens = (d.tokens || []).filter((t) => t.native && typeof t.market_cap === "number").sort((a, b) => (a.liq_to_mcap ?? 99) - (b.liq_to_mcap ?? 99));
      render();
    }).catch(() => {
      document.getElementById("updated").textContent = "Could not load snapshot right now. Please retry.";
    });
  </script>
</body>
</html>`;
}

export function termsHtml() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Terms of Use</title></head><body style="font-family:system-ui,sans-serif;max-width:680px;margin:32px auto;padding:0 16px;line-height:1.6"><h1>Terms of Use</h1><p>This Telegram bot and Mini App provide informational on-chain liquidity metrics for Solana DePIN tokens and Bittensor Subtensor error decoding. Nothing displayed constitutes financial, investment, or trading advice.</p><p>Optional paid reports are processed via Telegram Stars (XTR). External swap links route through third-party non-custodial protocols (Jupiter, LI.FI); you are solely responsible for reviewing transactions in your wallet before signing.</p><p>Contact support via <code>/paysupport</code> inside the bot.</p></body></html>`;
}

export function privacyHtml() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Privacy Policy</title></head><body style="font-family:system-ui,sans-serif;max-width:680px;margin:32px auto;padding:0 16px;line-height:1.6"><h1>Privacy Policy</h1><p>We do not collect personal contact details, private keys, or wallet seed phrases. Commands are processed statelessly on Cloudflare Workers.</p><p>For optional Telegram Stars purchases, only the Telegram user ID, charge ID, timestamp, and amount are stored in Cloudflare KV solely to prevent duplicate deliveries and handle refund inquiries.</p><p>No data is sold or shared with third-party data brokers.</p></body></html>`;
}
