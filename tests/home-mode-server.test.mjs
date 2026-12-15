import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { OWNER, cleanup, start } from './_server.mjs'

after(cleanup)

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64')

// Режим главной «только картинка и кнопка Войти»: читает любой посетитель, меняет только владелец; картинка это подмена сайта `home-solo`.
describe('API /api/home-mode', () => {
  let s
  before(async () => (s = await start()))
  const file = () => {
    const form = new FormData()
    form.append('file', new Blob([PNG]), 'a.png')
    return fetch(s.base + '/api/site-images/home-solo/file', { method: 'POST', headers: { Authorization: `Bearer ${OWNER}` }, body: form })
  }

  test('читать можно без токена; по умолчанию выключено и без картинки', async () => {
    const r = await s.call('GET', '/api/home-mode')
    assert.equal(r.status, 200)
    assert.deepEqual(await r.json(), { minimal: false, src: '' })
  })

  test('менять может только владелец: без токена, с чужим и гость получают отказ', async () => {
    assert.equal((await s.call('PUT', '/api/home-mode', null, { minimal: true })).status, 401)
    assert.equal((await s.call('PUT', '/api/home-mode', 'wrong-token-value', { minimal: true })).status, 401)
    const g = await (await s.call('POST', '/api/guests', OWNER, { hours: 1 })).json()
    assert.equal((await s.call('PUT', '/api/home-mode', g.token, { minimal: true })).status, 403)
    assert.equal((await (await s.call('GET', '/api/home-mode')).json()).minimal, false)
  })

  test('не булево отклоняется 400', async () => {
    for (const bad of [{}, { minimal: 1 }, { minimal: 'true' }, null]) assert.equal((await s.call('PUT', '/api/home-mode', OWNER, bad)).status, 400, JSON.stringify(bad))
  })

  test('включение и выключение видны всем', async () => {
    assert.deepEqual(await (await s.call('PUT', '/api/home-mode', OWNER, { minimal: true })).json(), { minimal: true, src: '' })
    assert.equal((await (await s.call('GET', '/api/home-mode')).json()).minimal, true)
    assert.equal((await (await s.call('PUT', '/api/home-mode', OWNER, { minimal: false })).json()).minimal, false)
  })

  test('загруженная картинка попадает в ответ и отдаётся всем; «вернуть» убирает её', async () => {
    assert.equal((await file()).status, 201)
    const m = await (await s.call('GET', '/api/home-mode')).json()
    assert.match(m.src, /^\/api\/site-images\/file\/home-solo\?v=1$/)
    const img = await s.call('GET', m.src)
    assert.equal(img.status, 200)
    assert.equal(img.headers.get('content-type'), 'image/webp')
    assert.equal((await s.call('DELETE', '/api/site-images/home-solo', OWNER)).status, 200)
    assert.equal((await (await s.call('GET', '/api/home-mode')).json()).src, '')
  })
})
