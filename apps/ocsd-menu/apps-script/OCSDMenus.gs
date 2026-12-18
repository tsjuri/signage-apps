// OCSD Menus — hands the district's four menu calendars to the OCSD Menu app.
//
// The menus are public: Food Services publishes them on onteora.k12.ny.us as
// iCal feeds. This Google account subscribes to those feeds in Google Calendar
// (Google keeps them up to date), and this script reads the subscribed
// calendars and returns the menus as data:
//   { updated, meals: { 'elementary-breakfast': { 'YYYY-MM-DD': 'Waffles with Fruit, …' }, … } }
// Once a day, a GitHub job (tools/fetch-menus.mjs in tsjuri/signage-apps)
// fetches this and publishes it with the OCSD Menu app. No key needed: there's
// nothing private in it.
//
// Setup (once)
//   1. Google Calendar (this account) → Other calendars → + → From URL: add the
//      four feeds (Elementary Breakfast, Elementary Lunch, MS/HS Breakfast,
//      MS/HS Lunch). Their names come from the feeds; this script finds them
//      by name (Elementary / MS / HS + Breakfast / Lunch).
//   2. script.google.com → New project "OCSD Menus" → replace the code with this
//      whole file → Save.
//   3. Deploy → New deployment → Web app. Execute as: Me. Who has access: Anyone.
//      Approve access to Calendar. Copy the URL (ends in /exec).
//
// Test in a browser: <URL>  (shows which calendars it found and the menus)
// After changing this code: Deploy → Manage deployments → pencil → New version.

const DAYS_BACK = 3
const DAYS_AHEAD = 45

function doGet() {
  const cache = CacheService.getScriptCache()
  const hit = cache.get('menus')
  if (hit) return json(hit)
  const tz = Session.getScriptTimeZone()
  const now = new Date()
  const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - DAYS_BACK)
  const to = new Date(now.getFullYear(), now.getMonth(), now.getDate() + DAYS_AHEAD)
  const meals = {}
  const found = {}
  CalendarApp.getAllCalendars().forEach(function (cal) {
    const key = mealKey(cal.getName())
    if (!key) return
    found[key] = cal.getName()
    const days = meals[key] || (meals[key] = {})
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
