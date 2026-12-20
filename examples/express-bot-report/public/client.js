const statusElement = document.querySelector('#status')
const componentStateNames = {
  0: 'success',
  '-1': 'undefined',
  '-2': 'not_function',
  '-3': 'unexpected_behavior',
  '-4': 'null',
}

function loadBotLibrary() {
  const existing = document.querySelector('script[data-bot-library]')
  if (existing) {
    return Promise.resolve()
  }

  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = '/bot/static/bot-challenge.js'
    script.dataset.botLibrary = ''
    script.addEventListener('load', resolve, { once: true })
    script.addEventListener('error', () => reject(new Error('Bot-only library failed to load')), {
      once: true,
    })
    document.head.append(script)
  })
}

async function detectAndReport() {
  const BotD = await import('/bot/botd.js')
  const detector = await BotD.load({ monitoring: false })
  const result = detector.detect()
  const debug = {
    userAgent: navigator.userAgent,
    detections: detector.getDetections(),
    components: Object.fromEntries(
      Object.entries(detector.getComponents() ?? {}).map(([name, component]) => [
        name,
        component.state === 0
          ? { state: componentStateNames[component.state] }
          : { ...component, state: componentStateNames[component.state] ?? component.state },
      ]),
    ),
  }

  const response = await fetch('/bot/api/bot-report', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    credentials: 'same-origin',
    cache: 'no-store',
    body: JSON.stringify({ ...result, debug }),
  })

  if (!response.ok) {
    throw new Error(`Report request failed with status ${response.status}`)
  }

  const decision = await response.json()
  if (decision.loadBotLibrary === true) {
    await loadBotLibrary()
  }

  return result
}

detectAndReport()
  .then((result) => {
    statusElement.textContent = result.bot ? `Bot detected (${result.botKind})` : 'No bot detected'
  })
  .catch((error) => {
    console.error(error)
    statusElement.textContent = 'Bot detection was unavailable'
  })
