const assert = require('node:assert/strict')
const http = require('node:http')
const test = require('node:test')
const { createApp } = require('./server')

async function withServer(options, callback) {
  const server = http.createServer(createApp(options))
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))

  try {
    await callback(`http://127.0.0.1:${server.address().port}`)
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()))
    })
  }
}

test('stores the request IP and requests the bot-only library for a bot', async () => {
  let saved
  await withServer(
    {
      saveReport: async (report) => (saved = report),
      networkLookup: async () => ({
        asn: 'AS15169',
        country: 'United States',
        countryCode: 'US',
        prefixes: ['8.8.8.0/24'],
      }),
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/bot/api/bot-report`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-forwarded-for': '203.0.113.10',
        },
        body: JSON.stringify({ bot: true, botKind: 'headless_chrome' }),
      })

      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), { loadBotLibrary: true })
      assert.equal(saved.botKind, 'headless_chrome')
      assert.equal(saved.ip, '203.0.113.10')
      assert.equal(saved.asn, 'AS15169')
      assert.equal(saved.country, 'United States')
      assert.equal(saved.countryCode, 'US')
      assert.deepEqual(saved.prefixes, ['8.8.8.0/24'])
      assert.match(saved.detectedAt, /^\d{4}-\d{2}-\d{2}T/)
    },
  )
})

test('serves the detection page at /bot', async () => {
  await withServer({}, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/bot`)

    assert.equal(response.status, 200)
    assert.match(await response.text(), /<h1>BotD Express example<\/h1>/)
  })
})

test('serves the browser module as JavaScript under /bot', async () => {
  await withServer({}, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/bot/client.js`)

    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /^(?:text|application)\/javascript/)
    assert.match(await response.text(), /detectAndReport/)
  })
})

test('serves BotD from the same origin', async () => {
  await withServer({}, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/bot/botd.js`)

    assert.equal(response.status, 200)
    assert.match(response.headers.get('content-type'), /^(?:text|application)\/javascript/)
    assert.match(await response.text(), /export.*load/)
  })
})

test('does not request the bot-only library for a regular visitor', async () => {
  let saveCalled = false
  const logged = []
  await withServer(
    {
      saveReport: async () => {
        saveCalled = true
      },
      debug: true,
      logger: { log: (...values) => logged.push(values), error: () => {} },
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/bot/api/bot-report`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          bot: false,
          debug: {
            userAgent: 'Mozilla/5.0 test-browser',
            detections: { webdriver: { bot: false } },
            components: { webdriver: { state: 0 } },
          },
        }),
      })

      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), { loadBotLibrary: false })
      assert.equal(saveCalled, false)
      assert.equal(logged.length, 1)
      assert.match(logged[0][1], /"userAgent": "Mozilla\/5\.0 test-browser"/)
      assert.match(logged[0][1], /"webdriver"/)
    },
  )
})

test('detects a known spider from its user agent', async () => {
  let saved
  await withServer(
    {
      saveReport: async (report) => {
        saved = report
      },
      networkLookup: async () => ({
        asn: null,
        country: null,
        countryCode: null,
        prefixes: [],
      }),
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/bot/api/bot-report`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +https://www.google.com/bot.html)',
        },
        body: JSON.stringify({ bot: false }),
      })

      assert.deepEqual(await response.json(), { loadBotLibrary: true })
      assert.equal(saved.botKind, 'googlebot')
    },
  )
})

test('detects Yisou Spider from its user agent', async () => {
  let saved
  await withServer(
    {
      saveReport: async (report) => {
        saved = report
      },
      networkLookup: async () => ({
        asn: null,
        country: null,
        countryCode: null,
        prefixes: [],
      }),
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/bot/api/bot-report`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'user-agent': 'Mozilla/5.0 (compatible; YisouSpider/1.0; +https://www.yisou.com)',
        },
        body: JSON.stringify({ bot: false }),
      })

      assert.deepEqual(await response.json(), { loadBotLibrary: true })
      assert.equal(saved.botKind, 'yisouspider')
    },
  )
})

test('exposes saved reports through the backend API', async () => {
  const reports = [
    {
      botKind: 'headless_chrome',
      ip: '203.0.113.10',
      asn: 'AS64500',
      prefixes: ['203.0.113.0/24'],
    },
  ]
  await withServer(
    {
      saveReport: async () => {},
      getReports: () => reports,
      networkLookup: async () => ({ asn: null, country: null, countryCode: null, prefixes: [] }),
    },
    async (baseUrl) => {
      const response = await fetch(`${baseUrl}/bot/api/backend/reports`)
      assert.equal(response.status, 200)
      assert.deepEqual(await response.json(), { reports })
    },
  )
})

test('rejects an invalid detection result', async () => {
  await withServer({ saveReport: async () => assert.fail('invalid report was saved') }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/bot/api/bot-report`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ bot: 'yes' }),
    })

    assert.equal(response.status, 400)
  })
})

test('rejects malformed JSON with a client error', async () => {
  await withServer({ saveReport: async () => assert.fail('invalid report was saved') }, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/bot/api/bot-report`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: '{"bot":',
    })

    assert.equal(response.status, 400)
  })
})
