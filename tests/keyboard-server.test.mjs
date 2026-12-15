import { after, before, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { OWNER, cleanup, start } from './_server.mjs'

after(cleanup)

// Статистика тренажёра «Печать на корейском» лежит на сервере, только у владельца.
describe('API /api/keyboard-stats', () => {
  let server
  before(async () => {
    server = await start()
  })
  const NOW = Date.now()
  const round = (over = {}) => ({ t: NOW, level: 'words', cpm: 100, acc: 95, sec: 30, keys: 50, err: 3, ...over })
  const URL = '/api/keyboard-stats'

  test('без токена и с чужим закрыто', async () => {
    assert.equal((await server.call('GET', URL)).status, 401)
    assert.equal((await server.call('POST', URL, 'wrong-token-value', { round: round(), keys: {} })).status, 401)
  })

  test('пусто до первого раунда; раунды и клавиши складываются', async () => {
    assert.deepEqual(await (await server.call('GET', URL, OWNER)).json(), { rounds: [], keys: {} })
    assert.equal((await server.call('POST', URL, OWNER, { round: round(), keys: { KeyR: { hit: 4, miss: 1 } } })).status, 201)
    await server.call('POST', URL, OWNER, { round: round({ cpm: 120 }), keys: { KeyR: { hit: 2, miss: 0 }, 'KeyQ^': { hit: 1, miss: 0 } } })
    const got = await (await server.call('GET', URL, OWNER)).json()
    assert.deepEqual(got.rounds.map(r => r.cpm), [100, 120])
    assert.deepEqual(got.keys, { KeyR: { hit: 6, miss: 1 }, 'KeyQ^': { hit: 1, miss: 0 } })
  })

  test('неверные данные отклоняются 400 и сохранённое не портится', async () => {
    for (const bad of [
      { round: round({ level: 'другое' }), keys: {} },
      { round: round({ acc: 120 }), keys: {} },
      { round: round(), keys: { F12: { hit: 1, miss: 0 } } },
      { round: round(), keys: { KeyR: { hit: 'x', miss: 0 } } },
      { keys: {} },
    ]) assert.equal((await server.call('POST', URL, OWNER, bad)).status, 400, JSON.stringify(bad).slice(0, 60))
    assert.equal((await (await server.call('GET', URL, OWNER)).json()).rounds.length, 2)
  })

  test('перенос из браузера работает только пока на сервере пусто', async () => {
    const mine = { rounds: [round({ cpm: 1 })], keys: {} }
    const put = await server.call('PUT', URL, OWNER, mine)
    assert.equal(put.status, 200)
    assert.equal((await put.json()).rounds.length, 2, 'на сервере уже есть раунды: присланное не затирает')
    assert.equal((await server.call('DELETE', URL, OWNER)).status, 200)
    assert.deepEqual(await (await server.call('GET', URL, OWNER)).json(), { rounds: [], keys: {} })
    assert.deepEqual(await (await server.call('PUT', URL, OWNER, mine)).json(), { rounds: mine.rounds, keys: {} })
  })

  test('держится не больше 300 последних раундов', async () => {
    await server.call('DELETE', URL, OWNER)
    for (let i = 0; i < 3; i++) await server.call('POST', URL, OWNER, { round: round({ cpm: i }), keys: {} })
    const many = { rounds: Array.from({ length: 450 }, (_, i) => round({ cpm: i })), keys: {} }
    await server.call('DELETE', URL, OWNER)
    const put = await (await server.call('PUT', URL, OWNER, many)).json()
    assert.equal(put.rounds.length, 300)
    assert.equal(put.rounds.at(-1).cpm, 449)
  })
})
