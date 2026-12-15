import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { OWNER, cleanup, start } from './_server.mjs'

after(cleanup)

// Заметки под графиком уроков лежат на сервере, только у владельца.
describe('API /api/book-notes', () => {
  let server
  before(async () => {
    server = await start()
  })
  const URL = '/api/book-notes'

  test('без токена и с чужим закрыто', async () => {
    assert.equal((await server.call('GET', URL)).status, 401)
    assert.equal((await server.call('PUT', `${URL}/1A`, 'wrong-token-value', { text: 'x' })).status, 401)
  })

  test('сохраняется по книгам, пустой текст убирает заметку', async () => {
    assert.deepEqual(await (await server.call('GET', URL, OWNER)).json(), {})
    const put = await server.call('PUT', `${URL}/2A`, OWNER, { text: '5.09 урока не было' })
    assert.equal(put.status, 200)
    await server.call('PUT', `${URL}/1B`, OWNER, { text: 'болела голова' })
    const got = await (await server.call('GET', URL, OWNER)).json()
    assert.equal(got['2A'].text, '5.09 урока не было')
    assert.equal(got['1B'].text, 'болела голова')
    assert.equal(typeof got['2A'].at, 'number')
    await server.call('PUT', `${URL}/1B`, OWNER, { text: '   ' })
    assert.deepEqual(Object.keys(await (await server.call('GET', URL, OWNER)).json()), ['2A'])
  })

  test('чужая книга и неверный текст отклоняются 400', async () => {
    assert.equal((await server.call('PUT', `${URL}/9Z`, OWNER, { text: 'x' })).status, 400)
    assert.equal((await server.call('PUT', `${URL}/1A`, OWNER, { text: 5 })).status, 400)
    assert.equal((await server.call('PUT', `${URL}/1A`, OWNER, { text: 'x'.repeat(8001) })).status, 400)
    assert.equal((await server.call('PUT', `${URL}/1A`, OWNER, {})).status, 400)
    assert.equal(Object.keys(await (await server.call('GET', URL, OWNER)).json()).length, 1, 'сохранённое не испорчено')
  })
})
