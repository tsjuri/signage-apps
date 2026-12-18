#!/usr/bin/env bun
// Assembles dist/ for the OCSD Menu app. Its data (../data/ocsd-menus.json) is
// published by the site build from the repo's data/ folder, refreshed every
// morning by .github/workflows/menus.yml.
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { join } from 'node:path'

const DIST = 'dist'
rmSync(DIST, { recursive: true, force: true })
mkdirSync(join(DIST, 'fonts'), { recursive: true })
mkdirSync(join(DIST, '.well-known'), { recursive: true })

const v = createHash('sha256')
for (const f of ['app.js', 'styles.css', 'index.html', ...readdirSync('art').map((f) => join('art', f))]) v.update(readFileSync(f))
const VERSION = v.digest('hex').slice(0, 10)

copyFileSync('app.js', join(DIST, 'app.js'))
copyFileSync('styles.css', join(DIST, 'styles.css'))
mkdirSync(join(DIST, 'art'), { recursive: true })
for (const f of readdirSync('art')) copyFileSync(join('art', f), join(DIST, 'art', f))
writeFileSync(join(DIST, 'index.html'), readFileSync('index.html', 'utf8').replaceAll('__V__', VERSION))
for (const w of [500, 600, 800]) {
  copyFileSync(`node_modules/@fontsource/poppins/files/poppins-latin-${w}-normal.woff2`, join(DIST, `fonts/poppins-${w}.woff2`))
}

const manifest = {
  manifestVersion: '1',
  id: 'ocsd-menu',
  name: 'OCSD Menu',
  description:
    'The Onteora breakfast or lunch menu for the next five school days, read every morning from the district website (Food Services → Menus). Nothing to upload: pick the school level and meal. Add the app once per meal.',
  summary: 'This week’s Onteora breakfast or lunch, straight from the district website.',
  tags: ['Menu', 'School'],
  playback: { pacing: 'fixed', refreshIntervalS: 3600 },
  settings: {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    type: 'object',
    properties: {
      meal: {
        type: 'string',
        title: 'Meal',
        default: 'elementary-lunch',
        enum: ['elementary-lunch', 'elementary-breakfast', 'mshs-lunch', 'mshs-breakfast'],
        'x-enumLabels': ['Elementary lunch', 'Elementary breakfast', 'MS/HS lunch', 'MS/HS breakfast']
      }
    }
  },
  launch: {
    baseUrl: 'https://example.invalid/ocsd-menu/',
    template: '{?meal}'
  }
}
writeFileSync(join(DIST, '.well-known/signage-app.json'), `${JSON.stringify(manifest, null, 2)}\n`)
console.log('✓ ocsd-menu built')
