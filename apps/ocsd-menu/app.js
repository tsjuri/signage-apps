/* OCSD Menu — five rolling school days from the district's own menus.
 *
 * Food Services publishes the menus as iCal feeds on onteora.k12.ny.us; a
 * Google account subscribes to them, the OCSD Menus Apps Script
 * (apps-script/OCSDMenus.gs) reads them, and a GitHub job fetches that every
 * morning (tools/fetch-menus.mjs) and publishes it with this site as
 * ../data/ocsd-menus.json. Nothing to upload.
 *
 * Settings arrive in the URL (Anthias builds it from the app's settings form):
 *   meal   elementary-lunch (default) | elementary-breakfast | mshs-lunch | mshs-breakfast
 *   days   how many school days to show (default 5)
 *   season fall | winter | spring | summer: preview another season's banner
 */
;(function () {
  'use strict'

  var params = new URLSearchParams(window.location.search)
  var get = function (k) { return (params.get(k) || '').trim() }

  var MEALS = {
    'elementary-lunch': { meal: 'lunch', school: 'Elementary' },
    'elementary-breakfast': { meal: 'breakfast', school: 'Elementary' },
    'mshs-lunch': { meal: 'lunch', school: 'Middle & High School' },
    'mshs-breakfast': { meal: 'breakfast', school: 'Middle & High School' }
  }
  var KEY = MEALS[get('meal')] ? get('meal') : 'elementary-lunch'
  var MEAL = MEALS[KEY].meal
  var DATA_URL = '../data/ocsd-menus.json'

  // Season for the banner motifs: Sep–Nov fall, Dec–Feb winter, Mar–May spring,
  // Jun–Aug summer. ?season=… overrides it (for previewing).
  function setLook() {
    var m = new Date().getMonth()
    var season = ({ fall: 1, winter: 1, spring: 1, summer: 1 })[get('season')] ? get('season')
      : m >= 8 && m <= 10 ? 'fall' : m === 11 || m <= 1 ? 'winter' : m <= 4 ? 'spring' : 'summer'
    document.querySelector('.board').className = 'board meal-' + MEAL + ' season-' + season
  }
  setLook()
  setInterval(setLook, 60 * 60 * 1000)
  var DAYS = Math.min(Math.max(parseInt(get('days'), 10) || 5, 1), 7)
  var REFRESH_MS = 60 * 60 * 1000 // the data changes once a day; hourly is plenty
  var CACHE_KEY = 'ocsd-menu:' + KEY

  // ---------- dates ----------
  var pad = function (n) { return (n < 10 ? '0' : '') + n }
  var ymd = function (d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) }
  var isWeekend = function (d) { return d.getDay() === 0 || d.getDay() === 6 }

  // Today (or Monday, on a weekend) and the following school days.
  function schoolDays(n) {
    var d = new Date()
    d.setHours(12, 0, 0, 0)
    var out = []
    while (out.length < n) {
      if (!isWeekend(d)) out.push(new Date(d))
      d.setDate(d.getDate() + 1)
    }
    return out
  }

  // ---------- data ----------
  // Resolves to { 'YYYY-MM-DD': 'menu text' } for this screen's meal.
  function load() {
    return fetch(DATA_URL, { cache: 'no-store' })
      .then(function (r) { if (!r.ok) throw new Error('menus ' + r.status); return r.json() })
      .then(function (j) {
        var days = (j && j.meals && j.meals[KEY]) || null
        if (!days) throw new Error('no menu for ' + KEY)
        return days
      })
  }

  var SAMPLE = [
    'Chicken Tenders\nMashed Potatoes\nSteamed Broccoli\nand Assorted Fruit',
    'Deep Dish Pizza\nSalad of Mixed Greens\nand Assorted Fruit',
    'Beef or *Refried Bean* Tacos\nwith Cheddar Cheese, Brown Rice,\nShredded Lettuce, Chunky Salsa\nand Assorted Fruit',
    'School Closed',
    'Boneless Chicken Wings or\n*Southwest Veggie Bowl*\nwith Roasted Green Beans\nand Assorted Fruit'
  ]
  var SAMPLE_BREAKFAST = [
    'Pancakes\nFruit\nJuice and/or Milk',
    'Breakfast Scramble\nFruit\nJuice and/or Milk',
    'Bagel and Cream Cheese\nFruit\nJuice and/or Milk',
    'School Closed',
    'Waffles\nFruit\nJuice and/or Milk'
  ]
  function sample(days) {
    var out = { __sample: true }
    var list = MEAL === 'breakfast' ? SAMPLE_BREAKFAST : SAMPLE
    days.forEach(function (d, i) { out[ymd(d)] = list[i % list.length] })
    return out
  }

  // ---------- cache (per screen; survives a network blip or a reboot) ----------
  function saveCache(data) { try { localStorage.setItem(CACHE_KEY, JSON.stringify(data)) } catch (e) {} }
  function readCache() { try { return JSON.parse(localStorage.getItem(CACHE_KEY) || 'null') } catch (e) { return null } }

  // ---------- render ----------
  var $ = function (id) { return document.getElementById(id) }
  var el = function (tag, cls, text) {
    var n = document.createElement(tag)
    if (cls) n.className = cls
    if (text != null) n.textContent = text
    return n
  }

  var LUNCH_IMAGES = ['fruit.svg', 'tacos.svg', 'burger.svg', 'salad.svg', 'pizza.svg']
  var BREAKFAST_IMAGES = ['fruit.svg', 'pancakes.svg', 'eggs.svg', 'cereal.svg', 'waffle.svg']
  function renderBanner() {
    $('eyebrow').textContent = MEALS[KEY].school
    var h = $('heading')
    h.textContent = ''
    h.appendChild(document.createTextNode(MEAL === 'breakfast' ? 'Breakfast' : 'Lunch'))
    h.appendChild(document.createElement('br'))
    h.appendChild(document.createTextNode('Menu'))
    var imgs = MEAL === 'breakfast' ? BREAKFAST_IMAGES : LUNCH_IMAGES
    for (var i = 1; i <= 5; i++) $('img' + i).src = '../media/' + imgs[i - 1]
  }

  // Menu text into a paragraph: line breaks kept (CSS pre-line), *…* in italics
  // (the plant-based choice). Built from text nodes, never as HTML.
  function menuItem(text) {
    var p = el('p', 'day__item')
    String(text).split(/(\*[^*\n]+\*)/).forEach(function (part) {
      if (/^\*[^*]+\*$/.test(part)) p.appendChild(el('em', null, part.slice(1, -1)))
      else if (part) p.appendChild(document.createTextNode(part))
    })
    return p
  }

  function render(days, data) {
    var box = $('days')
    box.style.setProperty('--cols', days.length)
    box.textContent = ''
    var today = ymd(new Date())
    var bodies = []
    days.forEach(function (d) {
      var head = el('div', 'day__head' + (ymd(d) === today ? ' day--today' : ''))
      head.appendChild(el('span', 'day__name', d.toLocaleDateString(undefined, { weekday: 'long' })))
      head.appendChild(el('span', 'day__num', String(d.getDate())))
      box.appendChild(head)
    })
    days.forEach(function (d) {
      var body = el('div', 'day__body')
      var text = data && data[ymd(d)]
      body.appendChild(text ? menuItem(text) : el('p', 'day__empty', '—'))
      box.appendChild(body)
      bodies.push(body)
    })
    fit(bodies)
  }

  // One shared text size, the largest at which every column fits.
  function fit(bodies) {
    var u = Math.min(window.innerWidth / 100, window.innerHeight / 56.25)
    var lo = u * 1.2
    var hi = u * 2.7
    var fits = function (px) {
      bodies.forEach(function (b) { b.style.fontSize = px + 'px' })
      return bodies.every(function (b) { return b.scrollHeight <= b.clientHeight + 1 })
    }
    if (fits(hi)) return
    for (var k = 0; k < 14; k++) {
      var mid = (lo + hi) / 2
      if (fits(mid)) lo = mid
      else hi = mid
    }
    fits(lo)
  }

  function status(msg) {
    var s = $('status')
    s.textContent = msg || ''
    s.hidden = !msg
  }

  // ---------- loop ----------
  var lastData = readCache()
  var currentDays = []

  function refresh() {
    currentDays = schoolDays(DAYS)
    if (lastData) render(currentDays, lastData)
    return load()
      .then(function (data) {
        lastData = data
        saveCache(data)
        render(currentDays, data)
        $('sample-band').hidden = true
        status('')
      })
      .catch(function () {
        if (lastData) {
          render(currentDays, lastData)
          status('Menu unreachable — showing the last menu received')
        } else {
          render(currentDays, sample(currentDays))
          $('sample-band').hidden = false
        }
      })
  }

  function scheduleMidnight() {
    var now = new Date()
    var next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 30)
    setTimeout(function () { refresh(); scheduleMidnight() }, next - now)
  }

  function start() {
    renderBanner()
    var go = function () {
      refresh().then(function () { document.documentElement.dataset.state = 'ready' })
      setInterval(refresh, REFRESH_MS)
      scheduleMidnight()
      window.addEventListener('resize', function () { if (lastData) render(currentDays, lastData) })
      // The menu's font only starts loading once text uses it; fit again when it arrives.
      if (document.fonts && document.fonts.addEventListener) {
        document.fonts.addEventListener('loadingdone', function () { if (lastData) render(currentDays, lastData) })
      }
    }
    // Wait for the web font so the first fit measures the real glyphs.
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(go, go)
    else go()
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
})()
