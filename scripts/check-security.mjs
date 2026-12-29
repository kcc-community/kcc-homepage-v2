// Run from the repo root after npm run build and next start -H 127.0.0.1 -p 37863.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
const { i18n } = createRequire(import.meta.url)('../next-i18next.config.js')
const base = 'http://127.0.0.1:37863'
const source = readFileSync('src/constants/index.ts', 'utf8')
assert.doesNotMatch(source, /export const Ipfs(Uri)?\b/)
const pattern = /[a-f0-9]{32}:[a-f0-9]{640}|ipfs\.kcc\.network\/ipfs/i
let count = 0
for (const dir of ['.next/static', '.next/server', 'public']) {
  for (const name of readdirSync(dir, { recursive: true })) {
    const file = join(dir, name)
    if (!statSync(file).isFile()) continue
    assert.ok(!pattern.test(readFileSync(file, 'utf8')), 'Legacy IPFS config in ' + file)
    count++
  }
}
console.log('PASS: no legacy IPFS config in source or ' + count + ' generated/public files')
let pages = 0
for (const locale of i18n.locales) {
  const strings = JSON.parse(readFileSync('public/locales/' + locale + '/common.json', 'utf8'))
  for (const key of ['captcha', 'failed', 'error', 'success']) {
    assert.ok(strings['KCC_home_email_' + key], locale + ': ' + key)
  }
  const prefix = locale === i18n.defaultLocale ? '' : '/' + locale
  for (const route of ['', '/apps', '/apps/submit', '/gas-revenue', '/proof', '/missing-test-page']) {
    const url = base + prefix + route
    const result = await fetch(url, { redirect: 'error' })
    assert.equal(result.status, route === '/missing-test-page' ? 404 : 200, url)
    const h = result.headers
    assert.equal(h.get('x-powered-by'), null, url)
    assert.equal(h.get('x-frame-options'), 'DENY', url)
    assert.equal(h.get('x-content-type-options'), 'nosniff', url)
    assert.equal(h.get('strict-transport-security'), 'max-age=31536000', url)
    assert.equal(h.get('referrer-policy'), 'strict-origin-when-cross-origin', url)
    const csp = h.get('content-security-policy')
    assert.ok(csp?.includes("frame-ancestors 'none'") && csp.includes("object-src 'none'"), url)
    const scripts = csp.split('; ').find(item => item.startsWith('script-src '))
    assert.ok(scripts && !scripts.includes('unsafe-'), url)
    await result.arrayBuffer()
    pages++
  }
}
console.log('PASS: six response header checks on ' + pages + ' URLs including 404s')
