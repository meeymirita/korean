import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { close, load, stubLocalStorage } from './_load.mjs'

stubLocalStorage()
const M = await load('/src/data/calendarMarathon.ts')
const { STUDY } = await load('/src/data/korean/study.ts')
const { G } = await load('/src/data/korean/grammar.ts')
const { sanitize, bkKey } = await load('/src/data/calendarDemo.ts')
after(close)

const t0 = Date.now()
const plan = M.marathonPlan()
const ms = Date.now() - t0
const tasks = plan.flatMap(d => d.tasks)

describe('праздничный марафон: план на 11 дней (docs/calendar-demo.md)', () => {
  test('11 дней с 30 декабря 2026 по 9 января 2027, план считается быстро', () => {
    assert.equal(plan.length, 11)
    assert.equal(plan[0].day, '2026-12-30')
    assert.equal(plan[10].day, '2027-01-09')
    assert.ok(ms < 3000, `план считался ${ms} мс`)
  })

  test('каждое слово STUDY ровно в одном дне, дни поровну (разница не больше одного слова)', () => {
    const all = plan.flatMap(d => d.words.map(w => w.n))
    assert.equal(all.length, STUDY.length)
    assert.equal(new Set(all).size, STUDY.length)
    const lo = Math.floor(STUDY.length / plan.length)
    for (const d of plan) assert.ok(d.words.length >= lo && d.words.length <= lo + 1, `день ${d.no}: ${d.words.length}`)
  })

  test('грамматика только из вкладки «1A + Мои карточки»: 44 темы, каждая в одном дне, без книг 1B и 2A', () => {
    const ids = plan.flatMap(d => d.topics.map(t => t.id))
    assert.equal(ids.length, 44)
    assert.equal(new Set(ids).size, 44)
    for (const id of ids) {
      const g = G.find(x => x.id === id)
      assert.equal(g.st, 'ok', id)
      assert.ok(!g.bk || !/^(1B|2A) /.test(g.bk), id)
      assert.ok(!['past', 'past_i'].includes(id), id)
    }
  })

  test('в блоках грамматики от 10 до 12 предложений для перевода, без повторов между днями и без мусора', () => {
    const seen = new Set()
    for (const t of tasks.filter(x => x.assign?.mode === 'answers')) {
      assert.ok(t.assign.items.length >= 10 && t.assign.items.length <= 12, `${t.id}: ${t.assign.items.length}`)
      assert.equal(t.assign.key.length, t.assign.items.length, t.id)
      for (const [i, ru] of t.assign.items.entries()) {
        const ko = t.assign.key[i]
        assert.ok(!seen.has(ko) && !seen.has(ru), `повтор: ${ko}`)
        seen.add(ko)
        seen.add(ru)
        assert.ok(!/[\d/…]/.test(ru), ru)
      }
    }
  })

  test('в предложениях дня по 14 штук, без цифр в переводе и без повторов внутри дня', () => {
    for (const d of plan) {
      assert.equal(d.sentences.length, 14, `день ${d.no}`)
      assert.equal(new Set(d.sentences.map(s => s.ko)).size, 14)
      for (const s of d.sentences) assert.ok(!/\d/.test(s.ru), s.ru)
    }
  })

  test('слова по буквам не пишутся: нет ввода с клавиатуры, диктантов и чата с Claude вместо тренажёра', () => {
    for (const t of tasks) {
      for (const tool of t.tools ?? []) {
        assert.notEqual(tool.t, 'type', t.id)
        if (tool.t === 'sentences') assert.equal(tool.mode, 'build', t.id)
      }
      assert.ok(!/диктант|напечатай|пиши по памяти|печатать на клавиатуре/i.test(`${t.title} ${t.text}`), t.id)
    }
  })

  test('у каждого дела есть материал или инструмент (кроме прогулки с предложениями), id дел уникальны, время идёт вперёд', () => {
    assert.equal(new Set(tasks.map(t => t.id)).size, tasks.length)
    for (const d of plan) {
      let prev = ''
      for (const t of d.tasks) {
        assert.ok(t.show || t.tools?.length || t.assign, t.id)
        assert.ok(t.time > prev, `${t.id}: ${t.time} после ${prev}`)
        prev = t.time
      }
      assert.ok(prev < '23:59')
    }
  })
})

describe('календарь: хранение', () => {
  test('результаты дел с id вроде wA, g1, claude-exam не теряются при чтении сохранённого состояния', () => {
    const ids = ['2026-12-30:wA', '2026-12-30:g1', '2026-12-30:claude-exam']
    const raw = { v: 1, work: Object.fromEntries(ids.map(id => [id, { answer: '', verdict: 'ok', checked: true, res: { '가게': true, '눈': false } }])) }
    const s = sanitize(raw)
    for (const id of ids) assert.deepEqual(s.work[id]?.res, { '가게': true, '눈': false }, id)
  })

  test('книга 2A идёт после 1B, а не в середине 1A', () => {
    assert.ok(bkKey('2A 2-2 ③') > bkKey('1B 9-1 ②'))
    assert.ok(bkKey('1B 9-1 ②') > bkKey('6-2 ③'))
  })
})
