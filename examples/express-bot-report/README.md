# BotD Express app

Standalone Node.js 20+ app. No Yarn or BotD repository build is required.

## Run

```bash
cd examples/express-bot-report
npm ci
npm start
```

Open:

- Detection page: `http://localhost:3300/bot`
- Backend: `http://localhost:3300/bot/backend/`

## Add the bot-only script

Replace:

```text
public/static/bot-challenge.js
```

It is loaded from `/bot/static/bot-challenge.js` only after a bot is detected. To use another path,
change `script.src` in [public/client.js](public/client.js).

## How it works

1. BotD runs in the browser.
2. The result is sent to `POST /bot/api/bot-report`.
3. Only bot detections are saved and enriched with IP, country, ASN, and announced ASN prefixes.
4. The backend API is available at `GET /bot/api/backend/reports`.

The IP comes from Express `req.ip`, never from browser-submitted data. ASN address space is shown as
CIDR prefixes instead of expanding every IP address.

The example stores the latest 100 reports in memory. Pass `saveReport` and `getReports` to
`createApp` in [server.js](server.js) to use a database.

## Proxy

If behind a trusted reverse proxy:

```bash
TRUST_PROXY_HOPS=1 npm start
```

Use the exact number of trusted proxy hops. Do not trust all proxies.

## Before production

Protect `/bot/backend/` and `/bot/api/backend/reports` with authentication. Add rate limiting, CSRF
protection, persistent storage, retention controls, and lookup caching. Client-side BotD results
can be forged or omitted, so do not use them as the only security control.

## Test

```bash
npm test
```
