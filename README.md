# Telegram DePIN & Subtensor bot

A Telegram bot on Cloudflare Workers (webhook, no server) that answers from public data:

| Command | Answer |
| :--- | :--- |
| `/risk` | Solana-native DePIN tokens with the thinnest DEX liquidity relative to market cap |
| `/token GRASS` | Price and moves, market cap, Solana DEX liquidity by venue, holders and top-10 share, mint |
| `/decode 7 29` | Bittensor Subtensor error by pallet/error index, name, or `Module { index, error }` text |
| `/pro` | Full liquidity report for every Solana-native DePIN token, sold for 25 Telegram Stars |
| `/paysupport` | Payment help |

## Payments (Telegram Stars)
- `sendInvoice` with `currency: "XTR"` and an empty `provider_token`.
- `pre_checkout_query` is answered at once, accepting only the bot's own payload and price.
- `successful_payment` is recorded in Workers KV under its `telegram_payment_charge_id`, so a retried update never
  delivers twice.
- The webhook checks `X-Telegram-Bot-Api-Secret-Token` and only subscribes to `message` and `pre_checkout_query`.

## Data
- Solana DePIN figures: the public daily snapshot of
  [Solana DePIN Pulse](https://nguyenhuuthang1206-byte.github.io/solana-depin-pulse/) (CoinGecko plus onchain
  liquidity and holder data), cached 10 minutes.
- Subtensor errors: catalog extracted from runtime 498 metadata, bundled with the worker.

## Deploy
```bash
npm install
npm test
npx wrangler kv namespace create PAYMENTS      # put the id in wrangler.toml
node scripts/set_webhook.mjs ./bot.env https://telegram-depin-bot.<subdomain>.workers.dev
```
`bot.env` holds one line, `BOT_TOKEN=...` from @BotFather. The script stores the token and a random webhook secret as
Worker secrets, deploys, registers the webhook and the command menu, and prints only the bot name and the result.

## License
MIT
