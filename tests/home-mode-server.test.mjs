import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { OWNER, cleanup, start } from './_server.mjs'

after(cleanup)

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

// Стена из картинок на главной `/`: читает любой посетитель, меняет только владелец; картинки это подмены сайта `wall-<id>` и их превью `wallt-<id>`.
describe('API /api/home-mode', () => {
  let s
  before(async () => (s = await start()))
  const add = (token = OWNER, bytes = PNG) => {
    const form = new FormData()
    form.append('file', new Blob([bytes]), 'a.png')
    return fetch(s.base + '/api/home-mode/images', { method: 'POST', headers: token ? { Authorization: `Bearer ${token}` } : {}, body: form })
  }
  const get = async () => (await s.call('GET', '/api/home-mode')).json()
  const put = (body, token = OWNER) => s.call('PUT', '/api/home-mode', token, body)

  test('читать можно без токена; по умолчанию выключено, пусто, надпись по центру на плашке', async () => {
    const r = await s.call('GET', '/api/home-mode')
    assert.equal(r.status, 200)
    assert.deepEqual(await r.json(), { minimal: false, text: '', size: 7, font: 'sans', bold: true, color: 'dark', plate: true, pos: 'mc', items: [] })
  })

  test('менять может только владелец: без токена, с чужим и гость получают отказ', async () => {
    assert.equal((await put({ minimal: true }, null)).status, 401)
    assert.equal((await put({ minimal: true }, 'wrong-token-value')).status, 401)
    assert.equal((await add(null)).status, 401)
    const g = await (await s.call('POST', '/api/guests', OWNER, { hours: 1 })).json()
    assert.equal((await put({ minimal: true }, g.token)).status, 403)
    assert.equal((await add(g.token)).status, 403)
    assert.equal((await s.call('DELETE', '/api/home-mode/images/abcdef12', g.token)).status, 403)
    assert.equal((await get()).minimal, false)
  })

  test('неверные данные отклоняются 400', async () => {
    for (const bad of [{}, { minimal: 1 }, { minimal: 'true' }, { text: 5 }, { text: 'я'.repeat(301) }, { size: 'xl' }, { size: 1 }, { size: 30 }, { font: 'comic' }, { color: 'red' }, { pos: 'center' }, { bold: 'да' }, { plate: 1 }, { order: 'x' }, { order: ['нет'] }, null]) assert.equal((await put(bad)).status, 400, JSON.stringify(bad))
  })

  test('включение и выключение видны всем', async () => {
    assert.equal((await (await put({ minimal: true })).json()).minimal, true)
    assert.equal((await get()).minimal, true)
    assert.equal((await (await put({ minimal: false })).json()).minimal, false)
  })

  test('надпись: текст, размер, шрифт, цвет, плашка и место сохраняются, остальное не стирается', async () => {
    const r = await (await put({ text: 'Привет\nмир', size: 11.3, font: 'serif', bold: false, color: 'light', plate: false, pos: 'br' })).json()
    assert.deepEqual([r.text, r.size, r.font, r.bold, r.color, r.plate, r.pos], ['Привет\nмир', 11.5, 'serif', false, 'light', false, 'br'])
    assert.equal((await get()).pos, 'br')
    const r2 = await (await put({ size: 4 })).json()
    assert.deepEqual([r2.text, r2.size, r2.font, r2.pos], ['Привет\nмир', 4, 'serif', 'br'], 'одно поле не стирает остальные')
    assert.equal((await (await put({ text: '' })).json()).text, '', 'пустой текст убирает надпись')
  })

  test('картинки: добавляются в конец, у каждой размеры, файл и лёгкое превью', async () => {
    assert.equal((await add(OWNER, Buffer.from('это не картинка'))).status, 400)
    for (let i = 0; i < 3; i++) assert.equal((await add()).status, 201)
    const m = await get()
    assert.equal(m.items.length, 3)
    for (const it of m.items) {
      assert.match(it.id, /^[a-f0-9]{8}$/)
      assert.deepEqual([it.w, it.h], [1, 1])
      assert.match(it.src, /^\/api\/site-images\/file\/wall-[a-f0-9]{8}\?v=1$/)
      assert.match(it.thumb, /^\/api\/site-images\/file\/wallt-[a-f0-9]{8}\?v=1$/)
      for (const url of [it.src, it.thumb]) {
        const f = await s.call('GET', url)
        assert.equal(f.status, 200)
        assert.equal(f.headers.get('content-type'), 'image/webp')
      }
    }
  })

  test('порядок: меняется перестановкой, чужие и неполные списки отклоняются', async () => {
    const ids = (await get()).items.map(i => i.id)
    const order = [ids[2], ids[0], ids[1]]
    assert.deepEqual((await (await put({ order })).json()).items.map(i => i.id), order)
    assert.deepEqual((await get()).items.map(i => i.id), order, 'порядок хранится на сервере')
    for (const bad of [[ids[0]], [ids[0], ids[0], ids[1]], [...ids, 'abcdef12'], ['abcdef12', ids[1], ids[2]]]) assert.equal((await put({ order: bad })).status, 400, JSON.stringify(bad))
    assert.deepEqual((await get()).items.map(i => i.id), order)
  })

  test('удаление: картинка и превью пропадают, остальные остаются по порядку', async () => {
    const before = (await get()).items
    const gone = before[1]
    assert.equal((await s.call('DELETE', `/api/home-mode/images/${gone.id}`, OWNER)).status, 200)
    const after = await get()
    assert.deepEqual(after.items.map(i => i.id), before.filter(i => i.id !== gone.id).map(i => i.id))
    assert.equal((await s.call('GET', gone.src)).status, 404)
    assert.equal((await s.call('GET', gone.thumb)).status, 404)
    assert.equal((await s.call('DELETE', `/api/home-mode/images/${gone.id}`, OWNER)).status, 404)
    assert.equal((await s.call('DELETE', '/api/home-mode/images/..%2Fevil', OWNER)).status, 404)
  })
})
