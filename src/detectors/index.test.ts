import { detectors } from './index'
import { sources } from '../sources'
import { BotKind, BrowserEngineKind, BrowserKind, ComponentDict, State } from '../types'

describe('Detectors', () => {
  function chromeComponents(): ComponentDict {
    const components = Object.fromEntries(
      Object.keys(sources).map((key) => [key, { state: State.Undefined, error: 'Unavailable' }]),
    ) as ComponentDict
    return {
      ...components,
      pluginsLength: { state: State.Success, value: 0 },
      android: { state: State.Success, value: false },
      browserKind: { state: State.Success, value: BrowserKind.Chrome },
      browserEngineKind: { state: State.Success, value: BrowserEngineKind.Chromium },
      webDriver: { state: State.Success, value: false },
    }
  }

  it('does not classify desktop Chrome as a bot solely because its plugin list is empty', () => {
    const components = chromeComponents()
    for (const detector of Object.values(detectors)) {
      expect(Boolean(detector(components))).toBe(false)
    }
  })

  it('still detects WebDriver when the plugin list is empty', () => {
    const components = chromeComponents()
    components.webDriver = { state: State.Success, value: true }
    expect(detectors.detectWebDriver(components)).toBe(BotKind.HeadlessChrome)
  })
})
