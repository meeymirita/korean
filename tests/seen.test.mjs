// «Читал последний раз»: подписи, очистка и парность лимитов клиента и сервера.
import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { close, load } from './_load.mjs'

const m = await load('/src/lib/seen.ts')
after(close)
const server = readFileSync(new URL('../backend/src/progress/progress.service.ts', import.meta.url), 'utf8')

describe('lib/seen', () => {
  test('подписи: сегодня, вчера, дни, недели, месяцы', () => {
    const now = new Date(2026, 11, 12, 15).getTime()
    const ago = d => new Date(2026, 11, 12 - d, 9).getTime()
    assert.equal(m.seenLabel(ago(0), now), 'сегодня')
    assert.equal(m.seenLabel(ago(1), now), 'вчера')
    assert.equal(m.seenLabel(ago(3), now), '3 дня назад')
    assert.equal(m.seenLabel(ago(5), now), '5 дней назад')
    assert.equal(m.seenLabel(ago(21), now), '3 недели назад')
    assert.equal(m.seenLabel(ago(95), now), '3 месяца назад')
    assert.equal(m.seenLabel(now + 5000, now), 'сегодня')
  })

  test('очистка: только верные ключи и время, не больше лимита самых свежих', () => {
    assert.deepEqual(m.cleanRead(null), {})
    assert.deepEqual(m.cleanRead([1]), {})
    assert.deepEqual(m.cleanRead({ 'g:man': 5, 'x:man': 6, 'g:': 7, 'c:food-1': -3, 'c:ok': 1.5, 'c:fine': 9 }), { 'g:man': 5, 'c:fine': 9 })
    const many = Object.fromEntries(Array.from({ length: m.MAX_READ + 10 }, (_, i) => [`g:a${i}`, i + 1]))
    const cut = m.cleanRead(many)
    assert.equal(Object.keys(cut).length, m.MAX_READ)
    assert.ok(`g:a${m.MAX_READ + 9}` in cut && !('g:a0' in cut))
  })

  test('вид ключа и лимит те же, что на сервере', () => {
    assert.ok(server.includes(`const READ_KEY = ${m.READ_KEY_RE.toString()}`), 'READ_KEY на сервере отличается')
    assert.ok(server.includes(`const MAX_READ = ${m.MAX_READ}\n`), 'MAX_READ на сервере отличается')
  })
})
