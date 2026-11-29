import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { load, close } from './_load.mjs'

after(close)
const { ScrapeGuard, DEFAULTS, isToolUa, CLAIMED_BOT, botHost, decoyPath, TRAP_PATH } = await load('/src/lib/scrapeGuard.ts')
const CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'
const make = () => {
  let t = 1_000_000
  const g = new ScrapeGuard(DEFAULTS, () => t)
  return { g, tick: ms => (t += ms) }
}

describe('защита словаря от сбора', () => {
  test('человек с браузером и меткой не ограничивается', () => {
    const { g, tick } = make()
    for (let i = 0; i < 100; i++) {
      assert.equal(g.check('1.1.1.1', CHROME, { marked: true }), 'ok')
      tick(5000)
    }
  })

  test('программы для скачивания и пустой User-Agent получают подмену', () => {
    const { g } = make()
    for (const ua of ['curl/8.4.0', 'python-requests/2.31.0', 'Go-http-client/1.1', '', undefined, 'Mozilla', 'Scrapy/2.11 (+https://scrapy.org)', 'HeadlessChrome/120']) {
      assert.ok(isToolUa(ua), String(ua))
    }
    assert.ok(!isToolUa(CHROME))
    assert.ok(!isToolUa('Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)'))
    assert.equal(g.check('2.2.2.2', 'curl/8.4.0', { marked: true }), 'decoy')
  })

  test('слишком частые страницы: сначала подмена, потом отказ; со следующей минутой счёт сбрасывается, но подмена держится', () => {
    const { g, tick } = make()
    const seen = new Set()
    for (let i = 0; i < DEFAULTS.blockPerMin + 5; i++) seen.add(g.check('3.3.3.3', CHROME, { marked: true }))
    assert.deepEqual([...seen].sort(), ['block', 'decoy', 'ok'])
    tick(61_000)
    assert.equal(g.check('3.3.3.3', CHROME, { marked: true }), 'decoy', 'после срабатывания подмена держится 30 минут')
    tick(DEFAULTS.decoyMs + 1000)
    assert.equal(g.check('3.3.3.3', CHROME, { marked: true }), 'ok')
  })

  test('много страниц без метки браузера (нет JavaScript) тоже подмена', () => {
    const { g, tick } = make()
    let last = 'ok'
    for (let i = 0; i < DEFAULTS.noMarkPages; i++) {
      last = g.check('4.4.4.4', CHROME)
      tick(10_000)
    }
    assert.equal(last, 'decoy')
  })

  test('ловушка: сутки подмены; владелец и подлинный робот в счёт не идут', () => {
    const { g, tick } = make()
    g.trap('5.5.5.5')
    tick(23 * 3600_000)
    assert.equal(g.check('5.5.5.5', CHROME, { marked: true }), 'decoy')
    tick(2 * 3600_000)
    assert.equal(g.check('5.5.5.5', CHROME, { marked: true }), 'ok')
    for (let i = 0; i < 500; i++) assert.equal(g.check('6.6.6.6', 'curl/8', { human: true }), 'ok')
  })

  test('поисковые роботы: узнаются по названию, подлинность по домену обратного DNS', () => {
    assert.ok(CLAIMED_BOT.test('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'))
    assert.ok(CLAIMED_BOT.test('Mozilla/5.0 (compatible; YandexBot/3.0; +http://yandex.com/bots)'))
    assert.ok(!CLAIMED_BOT.test(CHROME))
    assert.ok(botHost('crawl-66-249-66-1.googlebot.com'))
    assert.ok(botHost('5-255-231-1.spider.yandex.com'))
    assert.ok(botHost('msnbot-40-77-167-1.search.msn.com'))
    assert.ok(!botHost('evil.example.com'))
    assert.ok(!botHost('googlebot.com.evil.ru'))
  })

  test('подмена: другое слово, одно и то же для одного адреса, никогда не та же страница', () => {
    const locs = ['/dict/가다', '/dict/나무', '/dict/물', '/dict/집']
    const a = decoyPath('/dict/물', '7.7.7.7', locs)
    assert.ok(a && a !== '/dict/물' && locs.includes(a))
    assert.equal(a, decoyPath('/dict/물', '7.7.7.7', locs))
    for (const p of locs) assert.notEqual(decoyPath(p, '8.8.8.8', locs), p)
    assert.equal(decoyPath('/dict/물', '7.7.7.7', []), null)
    assert.equal(decoyPath('/dict/물', '7.7.7.7', ['/dict/물']), null)
    assert.equal(TRAP_PATH, '/dict/full-list')
  })

  test('память не растёт: старые адреса вычищаются', () => {
    const { g, tick } = make()
    for (let i = 0; i < 50; i++) g.check('9.9.9.' + i, CHROME, { marked: true })
    tick(11 * 60_000)
    g.sweep()
    assert.equal(g.state.size, 0)
  })
})

describe('ограничение крупных выгрузок', () => {
  test('/words.json: сверх лимита за окно отказ, в новом окне снова можно, адреса считаются отдельно', async () => {
    const { BulkLimit } = await load('/src/lib/scrapeGuard.ts')
    let t = 0
    const b = new BulkLimit(3, 3600_000, () => t)
    assert.deepEqual([1, 2, 3, 4].map(() => b.check('1.1.1.1')), [true, true, true, false])
    assert.equal(b.check('2.2.2.2'), true)
    t += 3600_001
    assert.equal(b.check('1.1.1.1'), true)
  })
})
