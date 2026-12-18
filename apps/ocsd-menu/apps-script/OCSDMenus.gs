// OCSD Menus — hands the district's four menu calendars to the OCSD Menu app.
//
// The menus are public: Food Services publishes them on onteora.k12.ny.us as
// iCal feeds. This Google account subscribes to those feeds in Google Calendar
// (Google keeps them up to date), and this script reads those four calendars,
// and only those, and returns the menus as data:
//   { updated, meals: { 'elementary-breakfast': { 'YYYY-MM-DD': 'Waffles with Fruit, …' }, … } }
// Once a day, a GitHub job (tools/fetch-menus.mjs in tsjuri/signage-apps)
// fetches this and publishes it with the OCSD Menu app. No key needed: there's
// nothing private in it.
//
// Permissions: read-only access to Calendar (set in appsscript.json). The web
// page itself only ever reads the four calendars whose IDs setup() stored.
//
// Setup (once)
//   1. Google Calendar (this account) → Other calendars → + → From URL: add the
//      four feeds (Elementary Breakfast, Elementary Lunch, MS/HS Breakfast,
//      MS/HS Lunch). Keep the names they come with.
//   2. script.google.com → New project "OCSD Menus" → replace the code with this
//      whole file. Project Settings (gear) → tick "Show appsscript.json manifest
//      file in editor" → back in the editor, replace appsscript.json with the one
//      next to this file in the repository. Save.
//   3. Choose the function "setup" at the top and click Run. Approve the
//      (read-only) Calendar access. The log lists the four calendars it pinned.
//   4. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone.
//      Copy the URL (ends in /exec).
//
// Test in a browser: <URL>
// A calendar re-subscribed or added later: run setup() again.
// After changing this code: Deploy → Manage deployments → pencil → New version.

const DAYS_BACK = 3
const DAYS_AHEAD = 45
const MEALS = ['elementary-breakfast', 'elementary-lunch', 'mshs-breakfast', 'mshs-lunch']

// Run once from the editor: finds the four menu calendars by name and pins
// their IDs. Nothing else is stored, and nothing else is read later.
function setup() {
  const props = PropertiesService.getScriptProperties()
  const ids = {}
  CalendarApp.getAllCalendars().forEach(function (cal) {
    const key = mealKey(cal.getName())
    if (key && !ids[key]) ids[key] = cal.getId()
    if (key) Logger.log(key + '  ←  ' + cal.getName())
  })
  MEALS.forEach(function (m) { if (!ids[m]) Logger.log('NOT FOUND: ' + m) })
  props.setProperty('calendars', JSON.stringify(ids))
  CacheService.getScriptCache().remove('menus')
  Logger.log('Pinned ' + Object.keys(ids).length + ' of 4 menu calendars.')
}

function doGet() {
  const cache = CacheService.getScriptCache()
  const hit = cache.get('menus')
  if (hit) return json(hit)
  const ids = JSON.parse(PropertiesService.getScriptProperties().getProperty('calendars') || '{}')
  if (!Object.keys(ids).length) return json(JSON.stringify({ error: 'run setup() first' }))
  const tz = Session.getScriptTimeZone()
  const now = new Date()
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - DAYS_BACK)
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + DAYS_AHEAD)
  const meals = {}
  const found = {}
  MEALS.forEach(function (key) {
    const cal = ids[key] && CalendarApp.getCalendarById(ids[key])
    if (!cal) return
    found[key] = cal.getName()
    const days = (meals[key] = {})
    cal.getEvents(from, to).forEach(function (ev) {
      const start = ev.isAllDayEvent() ? ev.getAllDayStartDate() : ev.getStartTime()
      const d = Utilities.formatDate(start, tz, 'yyyy-MM-dd')
      const title = String(ev.getTitle() || '').replace(/\s+/g, ' ').trim()
      if (title) days[d] = days[d] ? days[d] + '\n' + title : title
    })
  })
  const out = JSON.stringify({ updated: new Date().toISOString(), calendars: found, meals: meals })
  cache.put('menus', out, 3600) // an hour; the feeds change once a month
  return json(out)
}

// "Elementary Breakfast Menu" -> elementary-breakfast; "MS/HS Lunch Menu" -> mshs-lunch
function mealKey(name) {
  const n = String(name).toLowerCase()
  const meal = /breakfast/.test(n) ? 'breakfast' : /lunch/.test(n) ? 'lunch' : ''
  if (!meal || !/menu/.test(n)) return ''
  if (/elementary|\belem\b/.test(n)) return 'elementary-' + meal
  if (/\bms\b|\bhs\b|ms\/hs|middle|high/.test(n)) return 'mshs-' + meal
  return ''
}

function json(s) {
  return ContentService.createTextOutput(s).setMimeType(ContentService.MimeType.JSON)
}
