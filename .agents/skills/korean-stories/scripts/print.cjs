// Run only on a fresh proof. No network or user browser profile.
const { chromium } = require('playwright')
const fs = require('node:fs')
const path = require('node:path')
const { pathToFileURL } = require('node:url')
const assert = require('node:assert/strict')

async function print(dir) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined })
  try {
    const results = []
    for (const [file, name, count] of [['index', 'Дело', 20], ['Ответы', 'Ответы', 4]]) {
      const page = await browser.newPage({ offline: true })
      await page.goto(pathToFileURL(path.resolve(dir, file + '.html')).href)
      await page.emulateMedia({ media: 'print' })
      const info = await page.evaluate(async () => {
        await document.fonts.ready
        await Promise.all([...document.images].map(img => img.decode()))
        const pages = [...document.querySelectorAll('section')]
        const ids = [...document.querySelectorAll('[id]')].map(e => e.id)
        const cover = document.querySelector('.cover img')
        return {
          count: pages.length,
          duplicate: ids.length !== new Set(ids).size,
          badLinks: [...document.links].filter(a => !ids.includes(a.hash.slice(1))).length,
          fields: document.querySelectorAll('textarea').length,
          wide: document.querySelector('#p2 .wide')?.naturalWidth,
          cover: cover && Math.min(cover.naturalWidth, cover.naturalHeight),
          overflow: pages.filter((e,i) => {
            const footer = e.querySelector('footer')
            return e.id !== 'p' + (i+1) || e.scrollHeight > e.clientHeight + 1 ||
              (footer && e.getBoundingClientRect().bottom - footer.getBoundingClientRect().bottom < 40)
          }).map(e => e.id)
        }
      })
      console.log(file, info)
      assert.equal(info.count, count)
      assert.ok(!info.duplicate && !info.badLinks && !info.overflow.length)
      assert.equal(info.fields, count === 4 ? 0 : path.basename(dir).startsWith('01 -') ? 41 : 37)
      if (count === 20) assert.ok(info.wide >= 1500, 'Use a separate high-resolution panorama')
      if (count === 20) assert.ok(info.cover >= 1200, 'Use a separate high-resolution cover')
      results.push([path.join(dir, name + '.pdf'), await page.pdf({ preferCSSPageSize: true, printBackground: true })])
      await page.emulateMedia({ media: 'screen' })
      for (const width of [320, 375]) {
        await page.setViewportSize({width, height: 760})
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
      }
      if (count === 20) {
        await page.fill('#q1', '테스트')
        await page.reload()
        assert.equal(await page.inputValue('#q1'), '테스트')
      }
      await page.close()
    }
    for (const [out] of results) assert.ok(!fs.existsSync(out), 'Use a new proof directory')
    for (const [out, pdf] of results) fs.writeFileSync(out, pdf, {flag: 'wx'})
  } finally { await browser.close() }
}
print(process.argv[2]).catch(e => { console.error(e); process.exitCode = 1 })
