import { after, afterEach, beforeEach, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { createPinia, setActivePinia } from 'pinia'
import { reply, offline } from './_helpers.mjs'
import { close, load, stubLocalStorage } from './_load.mjs'

const ls = stubLocalStorage()
const { useProgressStore } = await load('/src/stores/progress.ts')
const { GUEST_PAGES, GUEST_PRESETS, guestAllowed, guestPageId } = await load('/src/data/korean/guestPages.ts')
const { sections } = await load('/src/data/korean/sections.ts')
after(close)

const realFetch = globalThis.fetch

let store
beforeEach(() => {
  ls.clear()
  globalThis.fetch = offline
  setActivePinia(createPinia())
  store = useProgressStore()
})
afterEach(() => {
  store.disconnect() // гасит отложенную запись и гостевую память
  globalThis.fetch = realFetch
})

describe('гостевой режим: ничего не сохраняется', () => {
  const FUTURE = () => String(Date.now() + 3600_000)
  const guestReply = (expires = FUTURE()) => reply(200, {}, { 'X-Role': 'guest', 'X-Guest-Expires': expires })
  const real = () => ls // настоящее хранилище устройства (Map под заглушкой)

  test('срок гостя проверяется и при возвращении на вкладку, а не только по таймеру', async () => {
    const handlers = []
    globalThis.document = { visibilityState: 'visible', addEventListener: (type, fn) => type === 'visibilitychange' && handlers.push(fn) }
    try {
      let calls = 0
      globalThis.fetch = async (...a) => {
        calls++
        return guestReply(String(Date.now() + 200))(...a)
      }
      assert.equal(await store.connect('гость'), true)
      assert.equal(handlers.length, 1, 'обработчик возвращения на вкладку поставлен один раз')
      const before = calls
      globalThis.document.visibilityState = 'hidden'
      handlers[0]()
      assert.equal(calls, before, 'пока вкладка скрыта, ничего не проверяется')
      await new Promise(r => setTimeout(r, 260)) // срок вышел, таймер в спящей вкладке мог не сработать
      globalThis.document.visibilityState = 'visible'
      handlers[0]()
      await new Promise(r => setTimeout(r, 20))
      assert.ok(calls > before, 'при возвращении срок проверен заново (запрос на сервер)')
    } finally {
      delete globalThis.document
    }
  })

  test('вход гостем: полный доступ, прогресс чистый, роль и срок известны', async () => {
    store.record({ word: '사람', ok: true, source: 'game' }) // прогресс этого устройства до гостя
    globalThis.fetch = guestReply()
    assert.equal(await store.connect('гость'), true)
    assert.equal(store.unlocked, true)
    assert.equal(store.isGuest, true)
    assert.ok(store.guestExpires > Date.now())
    assert.deepEqual(store.data.words, {}, 'чужой прогресс гостю не виден')
    assert.equal(store.data.xp, 0)
  })

  test('ответы гостя не попадают ни в настоящий localStorage, ни на сервер', async () => {
    store.record({ word: '사람', ok: true, source: 'game' })
    await new Promise(r => setTimeout(r, 0)) // дать стору записать в хранилище
    const before = real().get('progress_v1')
    assert.ok(before, 'прогресс устройства записан до гостя')
    const calls = []
    globalThis.fetch = async (url, opt = {}) => (calls.push(`${opt.method ?? 'GET'} ${url}`), guestReply()())
    await store.connect('гость')
    for (let i = 0; i < 5; i++) store.record({ word: '학교', ok: true, source: 'game' })
    localStorage.setItem('hleb_game_v1', '{"гость":1}') // так пишет игра
    store.setProfile({ name: 'Гость' })
    await store.push()
    await new Promise(r => setTimeout(r, 1000))
    assert.equal(real().get('progress_v1'), before, 'прогресс устройства не тронут')
    assert.equal(real().has('hleb_game_v1'), false, 'статистика игры не сохранена')
    assert.equal(real().has('progress_outbox'), false, 'очередь действий не создана')
    assert.equal(store.data.xp, 50, 'но в самой сессии всё считается')
    assert.deepEqual(calls, ['POST /api/session', 'GET /api/progress'], 'на сервер ушли только вход и запись о входе, ни одного действия')
  })

  test('вход переживает перезагрузку, прогресс гостя нет', async () => {
    globalThis.fetch = guestReply()
    await store.connect('гость')
    store.record({ word: '학교', ok: true, source: 'game' })
    assert.equal(real().get('progress_role'), 'guest')
    assert.equal(real().get('progress_token'), 'гость')
    setActivePinia(createPinia()) // «перезагрузка»: новый стор читает то же хранилище
    const again = useProgressStore()
    assert.equal(again.isGuest, true)
    assert.equal(again.unlocked, true)
    assert.equal(again.data.xp, 0)
    again.disconnect()
  })

  test('выход: гостевая память выбрасывается, данные устройства на месте', async () => {
    store.record({ word: '사람', ok: true, source: 'game' })
    await new Promise(r => setTimeout(r, 0))
    globalThis.fetch = guestReply()
    await store.connect('гость')
    store.record({ word: '학교', ok: true, source: 'game' })
    store.disconnect()
    assert.equal(store.isGuest, false)
    assert.equal(store.unlocked, false)
    assert.equal(store.data.xp, 10)
    assert.ok(store.data.words['사람'])
    assert.equal(store.data.words['학교'], undefined)
    localStorage.setItem('check', '1') // настоящее хранилище снова на месте
    assert.equal(real().get('check'), '1')
  })

  test('срок вышел: 401 «expired» закрывает доступ с понятным сообщением', async () => {
    globalThis.fetch = guestReply()
    await store.connect('гость')
    globalThis.fetch = reply(401, { error: 'expired' })
    await store.init()
    assert.equal(store.unlocked, false)
    assert.equal(store.isGuest, false)
    assert.equal(store.syncMessage, 'срок гостевого доступа закончился')
    assert.equal(real().get('progress_role') ?? null, null)
  })

  test('токен владельца после гостевого возвращает обычный режим и данные с сервера', async () => {
    globalThis.fetch = guestReply()
    await store.connect('гость')
    globalThis.fetch = reply(200, { v: 1, updated: 5, xp: 70, words: { 사람: { ok: 1, bad: 0, streak: 1, last: 1 } } }, { 'X-Role': 'owner' })
    await store.connect('владелец')
    assert.equal(store.isGuest, false)
    assert.equal(store.unlocked, true)
    assert.equal(store.data.xp, 70)
    assert.ok(store.data.words['사람'], 'прогресс владельца с сервера')
  })

  test('очередь владельца не теряется и не уходит на сервер, пока вошёл гость', async () => {
    ls.set('progress_token', 'владелец')
    ls.set('progress_verified', '1')
    ls.set('progress_outbox', JSON.stringify([{ type: 'reset' }]))
    setActivePinia(createPinia())
    store = useProgressStore()
    const calls = []
    globalThis.fetch = async (url, opt = {}) => (calls.push(`${opt.method ?? 'GET'} ${url}`), guestReply()())
    await store.connect('гость')
    await new Promise(r => setTimeout(r, 1000))
    assert.ok(!calls.some(c => c.includes('/api/ops')), 'ни одного действия на сервер')
    store.disconnect()
    assert.equal(JSON.parse(ls.get('progress_outbox')).length, 1, 'очередь владельца осталась в настоящем хранилище')
  })

  test('владелец создаёт, смотрит и отзывает гостевые токены', async () => {
    const calls = []
    globalThis.fetch = async (url, opt = {}) => {
      calls.push(`${opt.method} ${url}`)
      return reply(200, opt.method === 'GET' ? [{ id: 'a1', label: 'Лера', created: 1, expires: 2 }] : { id: 'a1', token: 'tok', ok: true })()
    }
    store.token // отдельный вход не нужен: методы просто шлют токен владельца
    const made = await store.createGuest(24, 'Лера')
    assert.equal(made.token, 'tok')
    assert.equal((await store.listGuests())[0].label, 'Лера')
    await store.revokeGuest('a1')
    assert.deepEqual(calls, ['POST /api/guests', 'GET /api/guests', 'DELETE /api/guests/a1'])
  })

  test('ошибки создания гостя объясняются человеческими словами, токен подтверждения уходит заголовком', async () => {
    globalThis.fetch = reply(403, {})
    await assert.rejects(() => store.createGuest(1, '', 'wrong'), /неверный токен подтверждения/)
    globalThis.fetch = reply(429, {})
    await assert.rejects(() => store.createGuest(1, '', 'x'), /слишком много попыток/)
    let sent
    globalThis.fetch = async (url, opt) => ((sent = opt.headers), reply(200, { id: 'g', token: 'T', label: '', created: 1, expires: 2 })())
    await store.createGuest(1, 'Лера', 'my-token')
    assert.equal(sent['X-Confirm-Token'], 'my-token')
  })
})

describe('гость: открыты только выбранные страницы', () => {
  test('заголовок X-Guest-Pages попадает в стор, запоминается и пропадает после выхода', async () => {
    globalThis.fetch = reply(200, {}, { 'X-Role': 'guest', 'X-Guest-Expires': String(Date.now() + 3600_000), 'X-Guest-Pages': 'grammar,game' })
    assert.equal(await store.connect('гость'), true)
    assert.deepEqual([...store.guestPages], ['grammar', 'game'])
    assert.equal(ls.get('progress_guest_pages'), 'grammar,game')
    store.disconnect()
    assert.deepEqual([...store.guestPages], [])
    assert.equal(ls.get('progress_guest_pages') ?? null, null)
  })

  test('без заголовка открыто всё', async () => {
    globalThis.fetch = reply(200, {}, { 'X-Role': 'guest', 'X-Guest-Expires': String(Date.now() + 3600_000) })
    await store.connect('гость')
    assert.deepEqual([...store.guestPages], [])
  })

  test('адрес → страница списка: вкладки справочника идут за «Справочником», игры за режимом', () => {
    assert.equal(guestPageId('/korean/grammar'), 'grammar')
    assert.equal(guestPageId('/korean/ref/cheat'), 'ref')
    assert.equal(guestPageId('/korean/ref'), 'ref')
    assert.equal(guestPageId('/game/home', { game: 'quick' }), 'quick')
    assert.equal(guestPageId('/game/home', { game: 'match' }), 'trainers')
    assert.equal(guestPageId('/game/home', {}), 'game')
    for (const open of ['/', '/korean/home', '/dict', '/dict/물', '/about', '/history', '/me']) assert.equal(guestPageId(open), null, open)
  })

  test('пустой список пускает везде, непустой только на отмеченное и на открытые всем страницы', () => {
    assert.ok(guestAllowed([], '/korean/grammar'))
    assert.ok(guestAllowed(['grammar'], '/korean/grammar'))
    assert.ok(!guestAllowed(['grammar'], '/korean/words'))
    assert.ok(!guestAllowed(['grammar'], '/game/home', { game: 'quick' }))
    assert.ok(guestAllowed(['quick'], '/game/home', { game: 'quick' }))
    assert.ok(guestAllowed(['grammar'], '/korean/home'))
    assert.ok(guestAllowed(['grammar'], '/dict/물'))
    assert.ok(guestAllowed(['ref'], '/korean/ref/numbers'))
  })

  test('в списке нет личных страниц владельца и вкладок справочника, а готовые наборы ссылаются только на существующие', () => {
    const ids = GUEST_PAGES.map(p => p.id)
    for (const s of sections) {
      if (s.owner || s.group === 'ref') assert.ok(!ids.includes(s.id), `${s.id} не должен быть в списке`)
      else if (s.id !== 'home') assert.ok(ids.includes(s.id), `${s.id} должен быть в списке`)
    }
    for (const id of ['game', 'grammar', 'words', 'ref', 'cabinet']) assert.ok(ids.includes(id), id)
    assert.equal(new Set(ids).size, ids.length)
    assert.deepEqual(GUEST_PRESETS[0].ids, ids)
    assert.deepEqual(GUEST_PRESETS.at(-1).ids, [])
    for (const p of GUEST_PRESETS) for (const id of p.ids) assert.ok(ids.includes(id))
  })
})
