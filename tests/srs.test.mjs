import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { close, load, stubLocalStorage } from './_load.mjs'

stubLocalStorage()
const { rate, ivlOf, STEPS, DEFAULT_EASE, MIN_EASE, MAX_IVL } = await load('/src/lib/srs.ts')
const review = await load('/src/data/review.ts')
const { normalize } = await load('/src/stores/progress.ts')
const { D } = await load('/src/data/korean/words.ts')
after(close)

const DAY = 86_400_000
const NOW = new Date(2026, 9, 30, 12, 0, 0).getTime()

describe('расписание повторения (SM-2 в облегчённом виде)', () => {
  test('слово без расписания считается по ступеням от серии, как раньше', () => {
    assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(streak => ivlOf({ streak })), [0, 1, 3, 7, 14, 30, 30])
  })

  test('верные ответы подряд растят интервал: 1, 3, затем в «лёгкость» раз', () => {
    let s = { streak: 0 }
    const steps = []
    for (let i = 0; i < 7; i++) {
      s = rate(s, 'good')
      steps.push(s.ivl)
    }
    assert.deepEqual(steps.slice(0, 2), [1, 3])
    for (let i = 1; i < steps.length; i++) assert.ok(steps[i] > steps[i - 1] || steps[i] === MAX_IVL, 'интервал растёт')
    assert.ok(steps.at(-1) <= MAX_IVL)
    assert.equal(s.ease, DEFAULT_EASE, 'у «помню» лёгкость не меняется')
  })

  test('«трудно»: серия на месте, лёгкость падает, интервал растёт слабее', () => {
    const base = { streak: 3, ease: 250, ivl: 10 }
    const hard = rate(base, 'hard')
    const good = rate(base, 'good')
    assert.equal(hard.streak, 3)
    assert.equal(hard.ease, 235)
    assert.equal(hard.ivl, 12)
    assert.ok(good.ivl > hard.ivl)
  })

  test('«не помню»: серия падает на 1, лёгкость падает, интервал по ступени', () => {
    const r = rate({ streak: 4, ease: 250, ivl: 40 }, 'again')
    assert.deepEqual(r, { streak: 3, ease: 230, ivl: STEPS[3] })
    assert.equal(rate({ streak: 0 }, 'again').ivl, 0)
  })

  test('лёгкость не падает ниже предела', () => {
    let s = { streak: 2, ease: 140, ivl: 3 }
    for (let i = 0; i < 5; i++) s = rate(s, 'hard')
    assert.equal(s.ease, MIN_EASE)
  })
})

describe('расписание в «Повторении»', () => {
  const [A, B] = [D[0].k, D[1].k]
  const data = patch => normalize({ v: 1, ...patch })

  test('своё расписание слова важнее ступеней: интервал 20 дней не подходит через 10', () => {
    const p = data({ words: { [A]: { ok: 4, bad: 0, streak: 4, last: NOW - 10 * DAY, ease: 250, ivl: 20 } } })
    assert.equal(review.dueWords(p, NOW).length, 0)
    assert.equal(review.dueWords(p, NOW + 11 * DAY).length, 1)
  })

  test('«знаю на самом деле» убирает слово из повторения, пока не истекла отсрочка', () => {
    const p = data({ words: { [A]: { ok: 1, bad: 1, streak: 0, last: NOW - 5 * DAY, hold: NOW + 30 * DAY }, [B]: { ok: 1, bad: 1, streak: 0, last: NOW - 5 * DAY } } })
    assert.deepEqual(review.dueWords(p, NOW).map(d => d.word.k), [B])
    assert.equal(review.dueWords(p, NOW + 31 * DAY).length, 2, 'после срока слово возвращается')
    assert.equal(review.groupStats(p, [A, B], NOW).due, 1)
    const s = review.pickSession(D.slice(0, 3), p, { size: 10, newLeft: 5, now: NOW, rnd: () => 0.5 })
    assert.ok(!s.some(c => c.key === A), 'в раунд оно не попадает')
  })

  test('новые поля сохраняются при загрузке данных', () => {
    const p = data({ words: { [A]: { ok: 1, bad: 0, streak: 1, last: 1, ease: 235, ivl: 12, hold: 99, junk: 1 } } })
    assert.deepEqual(p.words[A], { ok: 1, bad: 0, streak: 1, last: 1, ease: 235, ivl: 12, hold: 99 })
  })
})
