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

1. BotD is served by this Node app from `/bot/botd.js` and runs in the browser.
2. The result is sent to `POST /bot/api/bot-report`.
3. Only bot detections are saved and enriched with IP, country, ASN, and announced ASN prefixes.
4. The backend API is available at `GET /bot/api/backend/reports`.

The IP comes from Express `req.ip`, never from browser-submitted data. ASN address space is shown as
CIDR prefixes instead of expanding every IP address.

BotD is installed through npm and served from the same origin. No request to `openfpcdn.io` is
required at runtime.

The example stores the latest 100 reports in memory. Pass `saveReport` and `getReports` to
`createApp` in [server.js](server.js) to use a database.

## Debug determination

Start the app with:

```bash
BOTD_DEBUG=1 npm start
```

The terminal will print the final bot result, each detector result, and collection states/errors
for each detection run. It prints the request `userAgent` and browser-reported
`diagnostics.userAgent` separately so user-agent rewrites by a proxy or client are visible. States
mean:

- `success`: the source was collected
- `undefined`: an optional browser API/property is unavailable
- `not_function`: a function-like browser API was not callable
- `unexpected_behavior`: collection behaved unexpectedly
- `null`: the source returned `null`

`undefined` and `null` are often normal browser differences, not a bot verdict. BotD uses the
detectors' combined result. Successful component values are omitted from the payload.

The backend also classifies common crawler user agents, including Googlebot, Bingbot, Baiduspider,
YisouSpider, and generic crawlers/spiders. This is a separate server signal: BotD itself only
detects browser automation. A crawler that changes its user agent may evade this string-based
check. Crawlers that do not execute JavaScript must be identified when serving pages, because they
will not call the browser report endpoint.

## Proxy

If behind a trusted reverse proxy:

```bash
TRUST_PROXY_HOPS=1 npm start
```

Use the exact number of trusted proxy hops. Do not trust all proxies.
The default trusts only loopback proxies, which supports a local nginx reverse proxy while rejecting
forwarded IP headers from a direct external connection.

## nginx

Proxy the complete `/bot` path to Node. An exact `/bot` location that does not include
`/bot/client.js`, `/bot/backend.js`, and the API routes causes nginx to return its own HTML 404
page:

```nginx
location ^~ /bot {
  proxy_pass http://127.0.0.1:3300;
  proxy_http_version 1.1;
  proxy_set_header Host $host;
  proxy_set_header X-Real-IP $remote_addr;
  proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
  proxy_set_header X-Forwarded-Proto $scheme;
}
```

The `^~` prefix is required on servers that also have a global regex for static files such as
`location ~* \.(js|css|...)$`. Without it, nginx's regex location handles `/bot/client.js` before
this proxy and may return an HTML 404 from the web root.

Do not add a trailing slash to `proxy_pass` here; Express expects the full `/bot/...` path. Keep
the Node app running on port 3300 (or update the upstream port). Reload nginx after the change and
verify:

```bash
curl -I https://www.meinit.net/bot/client.js
```

The response must be `200` with a JavaScript content type, not `text/html`.

## Before production

Protect `/bot/backend/` and `/bot/api/backend/reports` with authentication. Add rate limiting, CSRF
protection, persistent storage, retention controls, and lookup caching. Client-side BotD results
can be forged or omitted, so do not use them as the only security control.

## Test

```bash
npm test
```
