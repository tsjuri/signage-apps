#!/usr/bin/env node
// Reads the district's menu pages (the "ADA-compliant" web versions on
// onteora.k12.ny.us) and writes data/ocsd-menus.json for the OCSD Menu app:
//   { updated, meals: { 'elementary-lunch': { 'YYYY-MM-DD': 'text' }, ... } }
// Item text keeps the page's line breaks (\n); *stars* mark italics (the
// plant-based choice). A meal whose page can't be read or parsed keeps its
// previous data, so a bad morning never blanks the screens.
// Run daily by .github/workflows/menus.yml.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const PAGES = {
  'elementary-breakfast': 'https://www.onteora.k12.ny.us/fs/pages/2027',
  'elementary-lunch': 'https://www.onteora.k12.ny.us/fs/pages/2081',
  'mshs-breakfast': 'https://www.onteora.k12.ny.us/fs/pages/2068',
  'mshs-lunch': 'https://www.onteora.k12.ny.us/fs/pages/2028'
}
const OUT = new URL('../data/ocsd-menus.json', import.meta.url)
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', ndash: '–', mdash: '—', hellip: '…' }
const decode = (s) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e.toLowerCase()] ?? m)

// HTML -> lines of text. Block ends and <br> become line breaks, <em>/<i> become *…*.
export function textLines(html) {
  const body = html
    .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
  return decode(
    body
      // a link's text is one line marked with § (its own <br>s kept as ⏎)
      .replace(/<a\b[^>]*>([\s\S]*?)<\/a>/gi, (_, t) => `\n§${t.replace(/<\s*br\s*\/?>/gi, '⏎').replace(/<\/?\s*(p|div|span)\b[^>]*>/gi, ' ')}\n`)
      .replace(/<\s*br\s*\/?>/gi, '\n')
      .replace(/<\s*\/?\s*(em|i)\b[^>]*>/gi, '*')
      .replace(/<\/?\s*(p|div|li|ul|ol|h[1-6]|tr|td|th|table|section|article|header|footer|dt|dd|dl)\b[^>]*>/gi, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .split('\n')
    .map((l) => l.replace(/[ \t\u00a0]+/g, ' ').replace(/\*\s*\*/g, '').trim())
    .filter(Boolean)
}

const DATE = /^([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})$/
// Each day on the page: a date line ("Dec 18 2026"), a label ("Elementary
// Lunch Menu"), then the items as the text of one link. Without a link, up to
// three plain lines are taken instead.
export function parse(html) {
  const lines = textLines(html)
  const days = {}
  let cur = null
  for (const line of lines) {
    const m = DATE.exec(line)
    if (m && MONTHS.includes(m[1].toLowerCase())) {
      const mo = MONTHS.indexOf(m[1].toLowerCase()) + 1
      cur = `${m[3]}-${String(mo).padStart(2, '0')}-${String(+m[2]).padStart(2, '0')}`
      days[cur] = []
      continue
    }
    if (!cur) continue
    const isLink = line.startsWith('§')
    const text = (isLink ? line.slice(1) : line).trim()
    if (/^(elementary|ms\/hs|ms|hs|middle|high)\b.*\b(breakfast|lunch)\s+menu$/i.test(text) || /^(breakfast|lunch)\s+menu$/i.test(text)) continue
    if (!text) continue
    const day = days[cur]
    if (isLink) { day.link = day.link || text; continue }
    if (day.length < 3) day.push(text)
  }
  const out = {}
  for (const [d, day] of Object.entries(days)) {
    const t = day.link ? day.link.split('⏎').map((l) => l.trim()).filter(Boolean).join('\n') : day.join('\n')
    if (t) out[d] = t
  }
  return out
}

async function main() {
  const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { meals: {} }
  const meals = { ...prev.meals }
  let ok = 0
  for (const [meal, url] of Object.entries(PAGES)) {
    try {
      const res = await fetch(url, { headers: { 'user-agent': 'OCSD signage menu reader (github.com/tsjuri/signage-apps)' } })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const days = parse(await res.text())
      const n = Object.keys(days).length
      if (!n) throw new Error('no days found on the page')
      meals[meal] = days
      ok++
      console.log(`✓ ${meal}: ${n} days (${Object.keys(days)[0]} … ${Object.keys(days).at(-1)})`)
      for (const [d, t] of Object.entries(days).slice(0, 2)) console.log(`    ${d}: ${t.replace(/\n/g, ' / ')}`)
    } catch (e) {
      console.log(`✗ ${meal}: ${e.message} (keeping the previous data)`)
    }
  }
  if (!ok) { console.log('Nothing read; file left as it was.'); return }
  mkdirSync(new URL('../data/', import.meta.url), { recursive: true })
  writeFileSync(OUT, `${JSON.stringify({ updated: new Date().toISOString(), source: 'https://www.onteora.k12.ny.us/departments/food-services/menus', meals }, null, 1)}\n`)
}

if (import.meta.url === `file://${process.argv[1]}`) main()
