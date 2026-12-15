import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { close, load, stubLocalStorage } from './_load.mjs'

stubLocalStorage()

const hk = await load('/src/lib/hangulKeys.ts')
const kb = await load('/src/data/korean/keyboard.ts')
const st = await load('/src/data/korean/keyboardStats.ts')
const { normalize } = await load('/src/stores/progress.ts')
const { D } = await load('/src/data/korean/words.ts')
after(close)

const letters = text => hk.keysOfText(text).map(k => (k.key.code.startsWith('Key') ? k.key.code.slice(3).toLowerCase() : k.key.code) + (k.key.shift ? '^' : '')).join(' ')

describe('тренажёр печати: раскладка 두벌식', () => {
  test('простые слоги и слова', () => {
    assert.equal(letters('가'), 'r k')
    assert.equal(letters('한'), 'g k s')
    assert.equal(letters('한국어'), 'g k s r n r d j')
  })
  test('составные гласные и 받침 набираются двумя клавишами', () => {
    assert.equal(letters('와'), 'd h k') // ㅇ ㅗ ㅏ
    assert.equal(letters('의'), 'd m l') // ㅇ ㅡ ㅣ
    assert.equal(letters('값'), 'r k q t') // ㄱ ㅏ ㅂ ㅅ
    assert.equal(letters('읽'), 'd l f r') // ㅇ ㅣ ㄹ ㄱ
  })
  test('двойные буквы идут с Shift', () => {
    assert.equal(letters('까'), 'r^ k')
    assert.equal(letters('뼈'), 'q^ u')
    assert.equal(letters('얘'), 'd o^')
  })
  test('пробел и знаки', () => {
    assert.equal(letters('가 가.'), 'r k Space r k Period')
    assert.equal(letters('뭐?'), 'a n j Slash^')
  })
  test('отдельные буквы-чамо печатаются своей клавишей', () => {
    assert.equal(letters('ㅂ'), 'q')
    assert.equal(letters('ㅏ'), 'k')
  })
  test('нажатие сверяется с ожидаемой клавишей, Shift только где важен', () => {
    const q = { code: 'KeyQ', shift: false }
    assert.ok(hk.matches(q, { code: 'KeyQ', shiftKey: false }))
    assert.ok(!hk.matches(q, { code: 'KeyQ', shiftKey: true }))
    assert.ok(!hk.matches(q, { code: 'KeyW', shiftKey: false }))
    assert.ok(hk.matches({ code: 'KeyK', shift: false }, { code: 'KeyK', shiftKey: true }))
    assert.ok(hk.matches({ code: 'KeyR', shift: true }, { code: 'KeyR', shiftKey: true }))
  })
  test('нельзя набрать текст с чужими знаками', () => {
    assert.ok(hk.isTypable('저는 학생이에요.'))
    assert.ok(!hk.isTypable('abc'))
  })
})

describe('тренажёр печати: уровни', () => {
  test('каждый уровень выдаёт нужное число заданий, которые можно набрать', () => {
    for (const l of kb.KB_LEVELS) {
      const items = kb.kbItems(l.id)
      assert.equal(items.length, l.count, l.id)
      for (const t of items) assert.ok(hk.isTypable(t), `${l.id}: ${t}`)
    }
  })
  test('диктовка: у каждого слова есть перевод для показа, слова разные', () => {
    assert.ok(kb.KB_LEVELS.some(l => l.id === 'dictation' && l.label === 'Диктовка'))
    for (let i = 0; i < 20; i++) {
      const items = kb.kbItems('dictation')
      assert.equal(new Set(items).size, items.length, 'без повторов')
      for (const t of items) assert.ok(kb.customLabel(t)?.ru, 'нет перевода у ' + t)
    }
  })
  test('слоги собираются правильно', () => {
    const syl = kb.kbItems('syllables')
    for (const s of syl) assert.match(s, /^[가-힣]$/)
  })
  test('число нажатий считается по буквам', () => {
    assert.equal(kb.keyCount(['한', '값']), 7)
  })
})

describe('тренажёр печати: свои слова и предложения', () => {
  const p = normalize({ v: 1 })
  const weak = D.slice(0, 6).map(d => d.k)
  for (const k of weak) p.words[k] = { ok: 0, bad: 3, streak: 0, last: 1 }

  test('на выбор только то, что набирается этими клавишами, без повторов', () => {
    for (const kind of ['words', 'sentences']) {
      const pool = kb.customPool(kind, 'dict', p)
      assert.ok(pool.length > 100, kind)
      assert.equal(new Set(pool.map(i => i.text)).size, pool.length)
      for (const it of pool) assert.ok(hk.isTypable(it.text), `${kind}: ${it.text}`)
    }
  })
  test('слова и предложения берутся из одного словаря: у слова его пример', () => {
    const w = kb.customPool('words', 'dict', p).find(i => i.text === D[0].k)
    const s = kb.customPool('sentences', 'dict', p).find(i => i.text === D[0].s)
    assert.ok(w && s)
  })
  test('«Мои ошибки» и «Повторить» дают только слова из этих списков', () => {
    const mist = kb.customPool('words', 'mistakes', p).map(i => i.text)
    assert.ok(mist.length > 0 && mist.every(t => weak.includes(t)))
    const due = kb.customPool('words', 'due', p).map(i => i.text)
    assert.ok(due.length > 0 && due.every(t => weak.includes(t)))
    assert.deepEqual(kb.customPool('words', 'mistakes', normalize({ v: 1 })), [])
  })
  test('поиск находит по корейскому, переводу и русской форме', () => {
    const pool = kb.customPool('words', 'dict', p)
    assert.ok(kb.searchCustom(pool, D[0].k).some(i => i.text === D[0].k))
    assert.ok(kb.searchCustom(pool, 'ем').length > 0)
    assert.equal(kb.searchCustom(pool, '').length, 30)
    assert.deepEqual(kb.searchCustom(pool, 'zzzzzzzz'), [])
  })
  test('случайное не повторяет выбранное и заканчивается, когда выбрано всё', () => {
    const pool = kb.customPool('words', 'mistakes', p)
    const taken = []
    for (let i = 0; i < pool.length; i++) {
      const it = kb.randomCustom(pool, taken)
      assert.ok(it && !taken.includes(it.text))
      taken.push(it.text)
    }
    assert.equal(kb.randomCustom(pool, taken), null)
  })
  test('подпись выбранного находится по тексту слова или предложения', () => {
    assert.equal(kb.customLabel(D[0].k)?.word.k, D[0].k)
    assert.equal(kb.customLabel(D[0].s)?.text, D[0].s)
    assert.equal(kb.customLabel('нет такого'), null)
  })
})

describe('тренажёр печати: перевод у каждого предложения', () => {
  test('у всех предложений, которые можно набрать, есть перевод', () => {
    const sentences = kb.customPool('sentences', 'dict', { words: {}, log: [] })
    assert.ok(sentences.length > 500)
    for (const it of sentences) assert.ok(it.ru && it.ru !== '', it.text)
    assert.equal(sentences.filter(it => it.ru === it.word.t).length, 0, 'вместо перевода предложения не подставлен перевод слова')
  })
})

describe('тренажёр печати: статистика', () => {
  const round = (over = {}) => ({ t: Date.now(), level: 'words', cpm: 100, acc: 95, sec: 30, keys: 50, err: 3, ...over })

  test('пустое и битое сохранённое даёт пустую статистику', () => {
    for (const raw of [null, '', 'не json', 'null', '[]', '{"rounds":5}']) assert.deepEqual(st.parseStats(raw), st.emptyStats(), String(raw))
  })

  test('битые раунды и клавиши пропускаются, целые остаются', () => {
    const raw = JSON.stringify({ rounds: [round(), { level: 'x' }, { ...round(), cpm: 'много' }, { ...round(), acc: -1 }], keys: { KeyR: { hit: 3, miss: 1 }, KeyQ: { hit: 'x', miss: 0 }, KeyW: null } })
    const s = st.parseStats(raw)
    assert.equal(s.rounds.length, 1)
    assert.deepEqual(s.keys, { KeyR: { hit: 3, miss: 1 } })
  })

  test('addRound копит клавиши и не меняет прежнюю статистику', () => {
    const a = st.addRound(st.emptyStats(), round(), { KeyR: { hit: 4, miss: 1 } })
    const b = st.addRound(a, round(), { KeyR: { hit: 2, miss: 0 }, KeyQ: { hit: 1, miss: 0 } })
    assert.deepEqual(b.keys, { KeyR: { hit: 6, miss: 1 }, KeyQ: { hit: 1, miss: 0 } })
    assert.equal(a.rounds.length, 1)
    assert.deepEqual(a.keys, { KeyR: { hit: 4, miss: 1 } })
  })

  test('помнит только последние MAX_ROUNDS раундов', () => {
    let s = st.emptyStats()
    for (let i = 0; i < st.MAX_ROUNDS + 5; i++) s = st.addRound(s, round({ cpm: i }), {})
    assert.equal(s.rounds.length, st.MAX_ROUNDS)
    assert.equal(s.rounds[0].cpm, 5)
  })

  test('summarize: среднее по последним 10, сегодняшнее, сравнение с прошлыми 10', () => {
    const now = new Date(2026, 11, 15, 12).getTime()
    const old = new Date(2026, 11, 10, 12).getTime()
    let s = st.emptyStats()
    for (let i = 0; i < 10; i++) s = st.addRound(s, round({ t: old, cpm: 60 }), {})
    for (let i = 0; i < 10; i++) s = st.addRound(s, round({ t: now, cpm: 90, acc: 90, sec: 60, keys: 100 }), {})
    const r = st.summarize(s, now)
    assert.deepEqual([r.rounds, r.cpm, r.prevCpm, r.acc], [20, 90, 60, 90])
    assert.deepEqual([r.todayRounds, r.todayKeys, r.todaySec], [10, 1000, 600])
    assert.equal(st.summarize(st.emptyStats(), now).cpm, 0)
    assert.equal(st.summarize(st.addRound(st.emptyStats(), round(), {}), now).prevCpm, 0, 'меньше 20 раундов: сравнивать не с чем')
  })

  test('byLevel: по порядку уровней, только те, где были раунды', () => {
    let s = st.emptyStats()
    s = st.addRound(s, round({ level: 'words', cpm: 80 }), {})
    s = st.addRound(s, round({ level: 'words', cpm: 120, acc: 99 }), {})
    s = st.addRound(s, round({ level: 'letters', cpm: 50 }), {})
    const rows = st.byLevel(s, ['letters', 'syllables', 'words'])
    assert.deepEqual(rows.map(r => r.level), ['letters', 'words'])
    assert.deepEqual([rows[1].rounds, rows[1].best, rows[1].cpm, rows[1].acc], [2, 120, 100, 97])
  })

  test('hardKeys: нужно 5 попыток и ошибка, худшие первыми, с корейской буквой', () => {
    const s = { rounds: [], keys: {
      KeyR: { hit: 8, miss: 2 }, // 20%
      KeyQ: { hit: 3, miss: 3 }, // 50%
      KeyW: { hit: 2, miss: 1 }, // мало попыток
      KeyE: { hit: 50, miss: 0 }, // без ошибок
      KeyT: { hit: 1, miss: 4 }, // 80% (ㅅ)
    } }
    const h = st.hardKeys(s)
    assert.deepEqual(h.map(k => k.id), ['KeyT', 'KeyQ', 'KeyR'])
    assert.equal(h[0].name, 'ㅅ · T')
    assert.equal(h[0].rate, 80)
  })

  test('keyName: Shift-буквы, пробел и знаки', () => {
    assert.equal(st.keyName('KeyQ^'), 'ㅃ · Shift+Q')
    assert.equal(st.keyName('KeyK'), 'ㅏ · K')
    assert.equal(st.keyName('Space'), 'пробел')
    assert.equal(st.keyName('Digit1^'), 'знак !')
    assert.equal(st.keyId({ code: 'KeyQ', shift: true }), 'KeyQ^')
  })

  test('fmtTime', () => {
    assert.equal(st.fmtTime(45), '45 с')
    assert.equal(st.fmtTime(12 * 60), '12 мин')
    assert.equal(st.fmtTime(125 * 60), '2 ч 5 мин')
  })
})
