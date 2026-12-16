# BotD API Reference

## [Migration guide](./migration/v0_v2.md) from `v0.1`
## [Migration guide](./migration/v1_v2.md) from `v1`

## Installation

### Browser ECMAScript module

```html
<script>
    // Initialize the agent at application startup.
    const botdPromise = import('https://openfpcdn.io/botd/v2').then((Botd) => Botd.load())
    // Get detection results when you need them.
    botdPromise
        .then((botd) => botd.detect())
        .then((result) => console.log(result))
        .catch((error) => console.error(error))
</script>
```

[Run this code](https://stackblitz.com/edit/botd-v2-cdn?devtoolsheight=100&file=index.html)

For browsers that don't support [import](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/import)
see the [browser support guide](browser_support.md#import-support).

### Webpack/Rollup/NPM/Yarn

```bash
# Install the package first:
npm i @fingerprintjs/botd
# or
yarn add @fingerprintjs/botd
```

```js
import { load } from '@fingerprintjs/botd'

// Initialize an agent at application startup.
load()
    .then((botd) => botd.detect())
    .then((result) => console.log(result))
    .catch((error) => console.error(error))
```

[Run this code](https://stackblitz.com/edit/botd-v2-npm?devtoolsheight=100&file=index.js)

**When you run BotD installed with NPM or Yarn, the library will send AJAX requests to Fingerprint servers to collect usage statistics.**
When the `load` function runs, there is a 0.1% chance of sending a request.
The requests are sent at most once a week from one browser instance (unless the browser cache was cleared).
A request includes the following information:

-   The library version
-   The HTTP headers that the client sends, including the origin and the referrer of the page where the library runs
-   The IP of the client

You can turn off these requests by using the `monitoring` option:

```diff
const botdPromise = BotD.load({
+ monitoring: false
})
```

💡 Scripts downloaded from our CDN (https://openfpcdn.io) have monitoring disabled by default.

### CommonJS syntax:

```js
const { load } = require('@fingerprintjs/botd')

// Initialize an agent at application startup.
load()
    .then((botd) => botd.detect())
    .then((result) => console.log(result))
    .catch((error) => console.error(error))
```

## API

#### `BotD.load({ monitoring?: boolean }): Promise<BotDetector>`

Builds an instance of `BotDetector`. We recommend calling it as early as possible,
ideally during application startup. It returns a promise which you can chain on to call `BotDetector` methods later.

> It's needed only once per page/app. Then you can get detection results when you need them.

#### `botDetector.collect(): Promise<AbstractSourceDict>`

Performs data collection. Returns a promise which resolves to a dictionary of collected sources.

> You should not call this method directly if you called `BotD.load` previously.

#### `botDetector.detect(): Promise<BotDetectionResult>`

Performs bot detection. Returns an object that contains information if it's a bot and it's name.

> If you used `BotD.load` previously, you can call this method directly, otherwise you should call `botDetector.collect` first.

```ts
type BotDetectionResult =
    | {
          bot: true
          botKind: BotKind
      }
    | {
          bot: false
      }
```

```ts
enum BotKind {
    Unknown = 'unknown',
    HeadlessChrome = 'headless_chrome',
    PhantomJS = 'phantomjs',
    Nightmare = 'nightmare',
    Selenium = 'selenium',
    Electron = 'electron',
    NodeJS = 'nodejs',
    Rhino = 'rhino',
    CouchJS = 'couchjs',
    Sequentum = 'sequentum',
    SlimerJS = 'slimerjs',
    CefSharp = 'cefsharp',
}
```

## Error handling

You should always call both `load` and `detect` with a `.catch` function where you should handle possible errors, e.g.

```ts
load()
    .then((botd) => botd.detect())
    .then((result) => console.log(result))
    .catch((error) => console.error(error)) // <==== Add this
```

## Reporting detections to a backend

BotD runs in the browser and does not expose a trustworthy network IP. Send its detection result
to your same-origin backend, and have the backend capture the IP from the incoming request.
See the [Express reporting example](../examples/express-bot-report/README.md) for server-side
storage, country/ASN enrichment, an ASN-prefix dashboard, and conditional loading of another
JavaScript library.

Client-side BotD results can be forged or omitted. Do not use this report as the only control for
authentication, fraud prevention, or other security-sensitive decisions.
