const reportsElement = document.querySelector('#reports')
const statusElement = document.querySelector('#status')

function cell(row, value) {
  const element = document.createElement('td')
  element.textContent = value ?? 'Unavailable'
  row.append(element)
  return element
}

function renderReports(reports) {
  reportsElement.replaceChildren()

  for (const report of reports.toReversed()) {
    const row = document.createElement('tr')
    cell(row, report.detectedAt)
    cell(row, report.ip)
    cell(row, report.countryCode ? `${report.country} (${report.countryCode})` : report.country)
    cell(row, report.asn)
    cell(row, report.botKind)
    const prefixCell = cell(row)
    prefixCell.className = 'prefixes'
    const code = document.createElement('code')
    code.textContent = report.prefixes?.join(', ') || 'Unavailable'
    prefixCell.append(code)
    reportsElement.append(row)
  }

  statusElement.textContent = `${reports.length} report${reports.length === 1 ? '' : 's'}`
}

async function refresh() {
  try {
    const response = await fetch('/bot/api/backend/reports', { cache: 'no-store' })
    if (!response.ok) {
      throw new Error(`Backend returned ${response.status}`)
    }
    renderReports((await response.json()).reports)
  } catch (error) {
    console.error(error)
    statusElement.className = 'error'
    statusElement.textContent = 'Unable to load reports'
  }
}

refresh()
setInterval(refresh, 5000)
