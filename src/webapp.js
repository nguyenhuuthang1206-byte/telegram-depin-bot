// Lightweight Telegram Mini App HTML + Terms/Privacy pages served directly from the Worker.
// Includes AdsGram rewarded-ad hook (USDT/TON payouts) to unlock full table + DEX pool breakdown + CSV export,
// plus 1-tap Telegram Stars (/start=pro), Jupiter Blink, LI.FI SwapHub, and HopPay Private Send.

export function miniAppHtml({
  snapshotUrl,
  blinkBase,
  swapHubUrl,
  hoppayUrl = "https://hoppay-multihopper.pulse-x402-gateway.workers.dev",
  botUsername = "akepo_depin_bot",
  adsgramBlockId = "",
}) {
  const cfg = JSON.stringify({ snapshotUrl, blinkBase, swapHubUrl, hoppayUrl, botUsername, adsgramBlockId });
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
      --accent: #9945ff;
    }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 14px; background: var(--bg); color: var(--ink); font: 14px/1.45 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; }
    h1 { font-size: 18px; margin: 0 0 4px; }
    .sub { color: var(--muted); font-size: 12px; margin: 0 0 12px; }
    .kpis { display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 12px; }
    .kpi { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 10px 8px; text-align: center; }
    .kpi span { display: block; font-size: 11px; color: var(--muted); }
    .kpi b { font-size: 15px; }
    .toolbar { display: grid; grid-template-columns: 1fr auto; gap: 8px; margin-bottom: 8px; }
    .search, .sort-sel { padding: 9px 11px; border-radius: 10px; border: 1px solid var(--line); background: var(--card); color: var(--ink); font-size: 13px; }
    .search { width: 100%; min-width: 0; }
    .chips { display: flex; gap: 6px; overflow-x: auto; padding-bottom: 6px; margin-bottom: 10px; scrollbar-width: none; }
    .chips::-webkit-scrollbar { display: none; }
    .chip { flex: 0 0 auto; padding: 6px 10px; border-radius: 999px; border: 1px solid var(--line); background: var(--card); color: var(--muted); font-size: 12px; font-weight: 600; cursor: pointer; }
    .chip.active { background: rgba(20,241,149,.14); color: #14f195; border-color: rgba(20,241,149,.45); }
    .cta-row { display: grid; grid-template-columns: 1fr auto; gap: 8px; margin-bottom: 10px; }
    .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 12px; }
    .btn { display: inline-flex; align-items: center; justify-content: center; padding: 10px 12px; border-radius: 10px; border: 0; font-weight: 600; font-size: 13px; cursor: pointer; text-decoration: none; text-align: center; }
    .btn-primary { background: var(--btn); color: var(--btn-ink); }
    .btn-ghost { background: var(--card); color: var(--ink); border: 1px solid var(--line); }
    .btn-stars { background: rgba(250,204,21,.14); color: #fde047; border: 1px solid rgba(250,204,21,.35); white-space: nowrap; }
    .unlock { width: 100%; background: linear-gradient(90deg, #9945ff, #14f195); color: #051014; }
    .list { display: grid; gap: 8px; }
    .row { background: var(--card); border: 1px solid var(--line); border-radius: 10px; padding: 10px 12px; cursor: pointer; }
    .row-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .sym { font-weight: 700; font-size: 14px; }
    .meta { font-size: 12px; color: var(--muted); }
    .thin { color: var(--warn); font-weight: 600; }
    .good { color: var(--ok); font-weight: 600; }
    .swap-link { padding: 6px 10px; border-radius: 8px; background: rgba(20,241,149,.14); color: #14f195; text-decoration: none; font-size: 12px; font-weight: 600; white-space: nowrap; }
    .details { margin-top: 8px; padding-top: 8px; border-top: 1px solid var(--line); font-size: 12px; color: var(--muted); display: grid; gap: 4px; }
    .gate-note { margin-top: 10px; padding: 10px 12px; border-radius: 10px; border: 1px dashed var(--line); text-align: center; font-size: 12px; color: var(--muted); }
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
  <div class="toolbar">
    <input class="search" id="q" type="search" placeholder="Search symbol (RENDER, GRASS, HNT)..." />
    <select class="sort-sel" id="sort" aria-label="Sort tokens">
      <option value="liq_asc">Thinnest</option>
      <option value="mcap_desc">Top Mcap</option>
      <option value="top10_desc">Top10 %</option>
    </select>
  </div>
  <div class="chips" id="chips">
    <button class="chip active" data-filter="all" type="button">All</button>
    <button class="chip" data-filter="thin" type="button">Thin &lt;0.2%</button>
    <button class="chip" data-filter="whale" type="button">Whale ≥60%</button>
    <button class="chip" data-filter="Compute" type="button">Compute</button>
    <button class="chip" data-filter="Wireless" type="button">Wireless</button>
  </div>
  <div class="cta-row">
    <button class="btn unlock" id="unlock-btn" type="button">Unlock Full Table &amp; CSV (Free Ad)</button>
    <button class="btn btn-stars" id="pro-btn" type="button">25 ⭐ Pro</button>
  </div>
  <div class="actions">
    <a class="btn btn-primary" id="blink-btn" target="_blank" rel="noreferrer">Solana Swap (Blink)</a>
    <a class="btn btn-ghost" id="hub-btn" target="_blank" rel="noreferrer">EVM Bridge / Swap</a>
    <a class="btn btn-ghost" id="hoppay-btn" target="_blank" rel="noreferrer">Private Send (HopPay)</a>
    <button class="btn btn-ghost" id="share-btn" type="button">Share Risk Radar</button>
  </div>
  <div class="list" id="list"></div>
  <div class="gate-note" id="gate-note" hidden></div>
  <footer>
    Not financial advice · <a href="/terms">Terms</a> · <a href="/privacy">Privacy</a>
  </footer>
  <script>
    const CFG = ${cfg};
    const tg = window.Telegram?.WebApp;
    if (tg) { tg.ready(); tg.expand(); }
    document.getElementById("blink-btn").href = CFG.blinkBase;
    document.getElementById("hub-btn").href = CFG.swapHubUrl;
    document.getElementById("hoppay-btn").href = CFG.hoppayUrl;

    const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const fmtUsd = (v) => typeof v !== "number" || !Number.isFinite(v) ? "n/a" : v >= 1e9 ? "$" + (v/1e9).toFixed(2) + "B" : v >= 1e6 ? "$" + (v/1e6).toFixed(1) + "M" : v >= 1e3 ? "$" + (v/1e3).toFixed(1) + "K" : "$" + v.toFixed(0);
    let tokens = [];
    let unlocked = false;
    let activeFilter = "all";
    let expandedSym = "";

    function openTgLink(url) {
      if (tg && typeof tg.openTelegramLink === "function") tg.openTelegramLink(url);
      else window.open(url, "_blank", "noopener");
    }

    function filteredTokens() {
      const q = document.getElementById("q").value.trim().toLowerCase();
      const sortBy = document.getElementById("sort").value;
      const list = tokens.filter((t) => {
        if (q && !(t.symbol || "").toLowerCase().includes(q) && !(t.name || "").toLowerCase().includes(q)) return false;
        if (activeFilter === "thin") return typeof t.liq_to_mcap === "number" && t.liq_to_mcap < 0.002;
        if (activeFilter === "whale") return typeof t.top10_pct === "number" && t.top10_pct >= 60;
        if (activeFilter !== "all") return String(t.sector || "").toLowerCase().includes(activeFilter.toLowerCase());
        return true;
      });
      list.sort((a, b) => {
        if (sortBy === "mcap_desc") return (b.market_cap || 0) - (a.market_cap || 0);
        if (sortBy === "top10_desc") return (b.top10_pct || 0) - (a.top10_pct || 0);
        return (a.liq_to_mcap ?? 99) - (b.liq_to_mcap ?? 99);
      });
      return list;
    }

    function render() {
      const q = document.getElementById("q").value.trim();
      const filtered = filteredTokens();
      const cap = unlocked ? filtered.length : (q ? 4 : 6);
      const shown = filtered.slice(0, cap);
      const gate = document.getElementById("gate-note");
      if (!unlocked && filtered.length > cap) {
        gate.hidden = false;
        gate.textContent = "Showing " + shown.length + " of " + filtered.length + " tokens. Watch 1 short ad above to unlock all + DEX pool breakdown + CSV export.";
      } else {
        gate.hidden = true;
      }

      document.getElementById("list").innerHTML = shown.map((t) => {
        const ratio = typeof t.liq_to_mcap === "number" ? (t.liq_to_mcap * 100).toFixed(2) + "%" : "n/a";
        const cls = (t.liq_to_mcap || 0) < 0.005 ? "thin" : "good";
        const top10 = typeof t.top10_pct === "number" ? " · Top10 " + t.top10_pct.toFixed(0) + "%" : "";
        const swapUrl = CFG.blinkBase + "/?token=" + encodeURIComponent(t.symbol || "");
        const isOpen = expandedSym === t.symbol;
        const pools = Object.entries(t.dex_liquidity || {}).sort((a, b) => b[1] - a[1]).slice(0, 3)
          .map(([k, v]) => esc(k) + " " + fmtUsd(v)).join(" · ");
        const ch7 = typeof t.change_7d === "number" ? (t.change_7d > 0 ? "+" : "") + t.change_7d.toFixed(1) + "%" : "n/a";
        const holders = typeof t.holders === "number" ? t.holders.toLocaleString("en-US") : "n/a";
        const details = isOpen ? '<div class="details">' +
          '<div><b>7d:</b> ' + esc(ch7) + ' · <b>Holders:</b> ' + esc(holders) + '</div>' +
          '<div><b>DEX Pools:</b> ' + (pools || "See /token in bot") + '</div>' +
          '</div>' : "";
        return '<div class="row" data-sym="' + esc(t.symbol) + '">' +
          '<div class="row-top"><div><div class="sym">' + esc(t.symbol) + ' <span class="meta">(' + esc(t.sector || "DePIN") + ')</span></div>' +
          '<div class="meta">Mcap ' + fmtUsd(t.market_cap) + ' · Liq ' + fmtUsd(t.liquidity_usd) + ' (<span class="' + cls + '">' + ratio + '</span>)' + top10 + '</div></div>' +
          '<a class="swap-link" href="' + swapUrl + '" target="_blank" rel="noreferrer">Swap</a></div>' +
          details + '</div>';
      }).join("") || '<p class="sub">No matching token.</p>';
    }

    function exportCsv() {
      const rows = [["symbol", "name", "sector", "market_cap_usd", "liquidity_usd", "liq_to_mcap_pct", "top10_pct", "holders"]];
      for (const t of filteredTokens()) {
        rows.push([
          t.symbol || "",
          t.name || "",
          t.sector || "",
          t.market_cap ?? "",
          t.liquidity_usd ?? "",
          typeof t.liq_to_mcap === "number" ? (t.liq_to_mcap * 100).toFixed(4) : "",
          t.top10_pct ?? "",
          t.holders ?? "",
        ]);
      }
      const csv = rows.map((r) => r.map((v) => '"' + String(v).replace(/"/g, '""') + '"').join(",")).join("\\n");
      const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "solana-depin-liquidity.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }

    document.getElementById("q").addEventListener("input", render);
    document.getElementById("sort").addEventListener("change", render);
    document.getElementById("chips").addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      activeFilter = btn.dataset.filter || "all";
      document.querySelectorAll(".chip").forEach((c) => c.classList.toggle("active", c === btn));
      render();
    });
    document.getElementById("list").addEventListener("click", (e) => {
      if (e.target.closest(".swap-link")) return;
      const row = e.target.closest(".row");
      if (!row) return;
      const sym = row.dataset.sym || "";
      expandedSym = expandedSym === sym ? "" : sym;
      render();
    });

    document.getElementById("pro-btn").addEventListener("click", () => {
      openTgLink("https://t.me/" + encodeURIComponent(CFG.botUsername) + "?start=pro");
    });

    document.getElementById("share-btn").addEventListener("click", () => {
      const appUrl = "https://t.me/" + CFG.botUsername + "/app";
      const txt = "Live Solana DePIN liquidity & whale concentration scanner (updated daily):";
      openTgLink("https://t.me/share/url?url=" + encodeURIComponent(appUrl) + "&text=" + encodeURIComponent(txt));
    });

    document.getElementById("unlock-btn").addEventListener("click", async () => {
      if (unlocked) {
        exportCsv();
        return;
      }
      if (CFG.adsgramBlockId && window.Adsgram) {
        try {
          const ctrl = window.Adsgram.init({ blockId: String(CFG.adsgramBlockId) });
          await ctrl.show();
          unlocked = true;
          document.getElementById("unlock-btn").textContent = "Download CSV (" + tokens.length + " tokens)";
          render();
          return;
        } catch (e) {
          alert("Ad skipped or unavailable. Tap '25 ⭐ Pro' for the full instant report.");
          return;
        }
      }
      unlocked = true;
      document.getElementById("unlock-btn").textContent = "Download CSV (" + tokens.length + " tokens)";
      render();
    });

    fetch(CFG.snapshotUrl).then((r) => r.json()).then((d) => {
      document.getElementById("updated").textContent = "Snapshot: " + String(d.generated_at || "").slice(0, 16).replace("T", " ") + " UTC · Tap row for DEX pools";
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
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Terms of Use</title></head><body style="font-family:system-ui,sans-serif;max-width:680px;margin:32px auto;padding:0 16px;line-height:1.6"><h1>Terms of Use</h1><p>This Telegram bot and Mini App provide informational on-chain liquidity metrics for Solana DePIN tokens and Bittensor Subtensor error decoding. Nothing displayed constitutes financial, investment, or trading advice.</p><p>Optional paid reports are processed via Telegram Stars (XTR). External swap links route through third-party non-custodial protocols (Jupiter, LI.FI, MultiHopper); you are solely responsible for reviewing transactions in your wallet before signing.</p><p>Contact support via <code>/paysupport</code> inside the bot.</p></body></html>`;
}

export function privacyHtml() {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Privacy Policy</title></head><body style="font-family:system-ui,sans-serif;max-width:680px;margin:32px auto;padding:0 16px;line-height:1.6"><h1>Privacy Policy</h1><p>We do not collect personal contact details, private keys, or wallet seed phrases. Commands are processed statelessly on Cloudflare Workers.</p><p>For optional Telegram Stars purchases, only the Telegram user ID, charge ID, timestamp, and amount are stored in Cloudflare KV solely to prevent duplicate deliveries and handle refund inquiries.</p><p>No data is sold or shared with third-party data brokers.</p></body></html>`;
}
