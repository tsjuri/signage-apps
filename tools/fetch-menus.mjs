#!/usr/bin/env node
// Fetches the district menus from the OCSD Menus Apps Script (MENU_FEED_URL;
// see apps/ocsd-menu/apps-script/OCSDMenus.gs) and writes data/ocsd-menus.json
// for the OCSD Menu app:
//   { updated, meals: { 'elementary-lunch': { 'YYYY-MM-DD': 'text' }, ... } }
// A meal that comes back empty keeps its previous data, so a bad morning never
// blanks the screens. Run daily by .github/workflows/menus.yml.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const FEED = process.env.MENU_FEED_URL
const MEALS = ['elementary-breakfast', 'elementary-lunch', 'mshs-breakfast', 'mshs-lunch']
const OUT = new URL('../data/ocsd-menus.json', import.meta.url)

if (!FEED) { console.log('MENU_FEED_URL is not set; nothing to do.'); process.exit(0) }
const prev = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : { meals: {} }
const res = await fetch(FEED, { redirect: 'follow' })
if (!res.ok) { console.log(`✗ feed: HTTP ${res.status}; file left as it was.`); process.exit(0) }
const j = await res.json()
console.log('Calendars found:', JSON.stringify(j.calendars || {}))
const meals = { ...prev.meals }
let ok = 0
for (const m of MEALS) {
  const days = (j.meals || {})[m] || {}
  const n = Object.keys(days).length
  if (!n) { console.log(`✗ ${m}: no menu (keeping the previous data)`); continue }
  meals[m] = Object.fromEntries(Object.entries(days).sort(([a], [b]) => a.localeCompare(b)))
  ok++
  const keys = Object.keys(meals[m])
  console.log(`✓ ${m}: ${n} days (${keys[0]} … ${keys.at(-1)})`)
}
if (!ok) { console.log('Nothing read; file left as it was.'); process.exit(0) }
mkdirSync(new URL('../data/', import.meta.url), { recursive: true })
writeFileSync(OUT, `${JSON.stringify({ updated: new Date().toISOString(), source: 'onteora.k12.ny.us Food Services menu calendars', meals }, null, 1)}\n`)
