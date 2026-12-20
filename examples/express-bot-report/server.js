const path = require('node:path')
const express = require('express')

function readTrustProxyHops(value) {
  if (value == null || value === '') {
    return 'loopback'
  }

  const hops = Number(value)
  if (!Number.isInteger(hops) || hops < 0) {
    throw new Error('TRUST_PROXY_HOPS must be a non-negative integer')
  }

  return hops
}

function detectServerBot(userAgent) {
  const normalized = (userAgent ?? '').toLowerCase()
  const crawlers = [
    ['googlebot', 'googlebot'],
    ['bingbot', 'bingbot'],
    ['duckduckbot', 'duckduckbot'],
    ['yandexbot', 'yandexbot'],
    ['baiduspider', 'baiduspider'],
    ['yisouspider', 'yisouspider'],
    ['yisoubot', 'yisoubot'],
    ['yisou', 'yisou'],
    ['slurp', 'yahoo-slurp'],
    ['facebookexternalhit', 'facebookexternalhit'],
    ['twitterbot', 'twitterbot'],
    ['linkedinbot', 'linkedinbot'],
    ['applebot', 'applebot'],
    ['crawler', 'crawler'],
    ['spider', 'spider'],
  ]

  return crawlers.find(([marker]) => normalized.includes(marker))?.[1]
}

function createBotReportRepository() {
  const reports = []

  return {
    async save(report) {
      reports.push(report)
      if (reports.length > 100) {
        reports.shift()
      }
    },
    list() {
      return [...reports]
    },
  }
}

async function fetchJson(url) {
  const response = await fetch(url, {
    headers: { accept: 'application/json' },
    signal: AbortSignal.timeout(8000),
  })
  if (!response.ok) {
    throw new Error(`Network lookup failed with status ${response.status}`)
  }
  return response.json()
}

async function lookupNetworkContext(ip) {
  if (ip === '127.0.0.1' || ip === '::ffff:127.0.0.1' || ip === '::1') {
    return { asn: null, country: null, countryCode: null, prefixes: [] }
  }

  const address = (ip || '').replace(/^\[|\]$/g, '')
  const addressData = await fetchJson(`https://ipwho.is/${encodeURIComponent(address)}`)
  if (addressData.success === false || !addressData.connection?.asn) {
    throw new Error(addressData.message || 'ASN lookup returned no result')
  }

  const asn = Number(addressData.connection.asn)
  if (!Number.isInteger(asn) || asn < 1) {
    throw new Error('ASN lookup returned an invalid ASN')
  }

  const prefixData = await fetchJson(
    `https://stat.ripe.net/data/announced-prefixes/data.json?resource=AS${asn}`,
  )
  const prefixes = (prefixData.data?.prefixes ?? []).map(({ prefix }) => prefix).filter(Boolean)

  return {
    asn: `AS${asn}`,
    country: addressData.country || null,
    countryCode: addressData.country_code || null,
    prefixes,
  }
}

function createApp({
  saveReport,
  getReports,
  networkLookup = lookupNetworkContext,
  trustProxyHops = 'loopback',
  debug = process.env.BOTD_DEBUG === '1',
  logger = console,
} = {}) {
  const reportRepository = createBotReportRepository()
  saveReport ??= reportRepository.save
  getReports ??= reportRepository.list
  const app = express()
  const publicDirectory = path.join(__dirname, 'public')

  app.disable('x-powered-by')
  app.set('trust proxy', trustProxyHops)
  app.use(express.json({ limit: '8kb' }))

  app.get('/bot/botd.js', (req, res) => {
    res.sendFile(path.join(path.dirname(require.resolve('@fingerprintjs/botd')), 'botd.esm.js'))
  })

  app.get('/bot', (req, res) => {
    res.sendFile(path.join(publicDirectory, 'index.html'))
  })

  app.post('/bot/api/bot-report', async (req, res, next) => {
    const { bot, botKind, debug: diagnostics } = req.body ?? {}
    if (
      typeof bot !== 'boolean' ||
      (botKind !== undefined &&
        (typeof botKind !== 'string' || botKind.length === 0 || botKind.length > 64))
    ) {
      res.status(400).json({ error: 'Expected a BotD result with a boolean "bot" field' })
      return
    }

    const serverBotKind = detectServerBot(req.get('user-agent'))
    const finalBot = bot || Boolean(serverBotKind)
    const finalBotKind = serverBotKind ?? botKind

    if (debug) {
      logger.log(
        '[BotD]',
        JSON.stringify(
          {
            time: new Date().toISOString(),
            ip: req.ip,
            userAgent: req.get('user-agent') ?? null,
            botdResult: bot ? { bot: true, botKind } : { bot: false },
            serverResult: serverBotKind
              ? { bot: true, botKind: serverBotKind, userAgent: req.get('user-agent') }
              : { bot: false },
            finalResult: finalBot ? { bot: true, botKind: finalBotKind } : { bot: false },
            diagnostics,
          },
          null,
          2,
        ),
      )
    }

    if (!finalBot) {
      res.json({ loadBotLibrary: false })
      return
    }

    let network
    try {
      network = await networkLookup(req.ip)
    } catch (error) {
      logger.error(`Unable to enrich BotD report for ${req.ip}:`, error)
      network = { asn: null, country: null, countryCode: null, prefixes: [] }
    }

    const report = {
      botKind: finalBotKind ?? 'unknown',
      ip: req.ip,
      asn: network.asn,
      country: network.country,
      countryCode: network.countryCode,
      prefixes: network.prefixes,
      detectedAt: new Date().toISOString(),
    }

    try {
      await saveReport(report)
      res.json({ loadBotLibrary: true })
    } catch (error) {
      next(error)
    }
  })

  app.get('/bot/api/backend/reports', async (req, res, next) => {
    try {
      res.json({ reports: await getReports() })
    } catch (error) {
      next(error)
    }
  })

  app.use('/bot', express.static(publicDirectory))

  app.use((error, req, res, next) => {
    if (error instanceof SyntaxError && 'body' in error) {
      res.status(400).json({ error: 'Request body must be valid JSON' })
      return
    }

    if (res.headersSent) {
      next(error)
      return
    }
    logger.error(error)
    res.status(500).json({ error: 'Unable to save BotD report' })
  })

  return app
}

if (require.main === module) {
  const port = Number(process.env.PORT ?? 3300)
  const app = createApp({ trustProxyHops: readTrustProxyHops(process.env.TRUST_PROXY_HOPS) })
  app.listen(port, () => {
    console.log(`BotD example listening on http://localhost:${port}`)
    if (process.env.BOTD_DEBUG === '1') {
      console.log('BotD debug logging enabled')
    }
  })
}

module.exports = { createApp }
