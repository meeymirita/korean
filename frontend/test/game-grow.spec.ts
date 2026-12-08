import { describe, expect, it } from 'vitest'
import { boot, closeHelp } from './game-helpers'
import { LONG_ALL as LONG_SENTENCES, checkLong, growSteps, longWords } from '@/game/long-sentences'

// «Собери предложение»: уровень «Растёт» (ступени внутри длинного предложения).
const chips = () => [...document.querySelectorAll<HTMLButtonElement>('.levels .chip')]
const tiles = () => [...document.querySelectorAll<HTMLButtonElement>('#tiles .tile')]
const word = (b: Element) => (b.childNodes[0]?.textContent ?? '').trim()
const label = () => document.querySelector('.label')!.textContent!
const next = () => document.querySelector<HTMLButtonElement>('#nextBtn')
const stepWords = (x: (typeof LONG_SENTENCES)[number], ko: string) => longWords({ ...x, ko })

function start() {
  boot({ mode: () => 'build' })
  closeHelp()
  chips().find(b => b.textContent === 'Растёт')!.click()
}
function answer(words: string[]) {
  const used = new Set<number>()
  for (const w of words) {
    const i = tiles().findIndex((b, k) => !used.has(k) && word(b) === w)
    expect(i, `нет плитки ${w}`).toBeGreaterThanOrEqual(0)
    used.add(i)
    tiles()[i]!.click()
  }
  document.querySelector<HTMLButtonElement>('#chk')!.click()
}
/** Предложение на экране: по номеру части и числу частей из подписи, переводу части и плиткам (у разных предложений части могут переводиться одинаково). */
const current = () => {
  const m = /часть (\d+) из (\d+)/.exec(label())!
  const k = Number(m[1]) - 1
  const n = Number(m[2])
  const prompt = document.querySelector('.prompt')!.textContent
  // «уже есть: …» в подписи с третьего задания и далее отличает предложения, у которых первые части совпадают
  const prefix = /\(уже есть: (.*)\)$/.exec(label())?.[1] ?? ''
  const have = tiles().map(word)
  // подходящих может быть несколько (у частей одинаковый перевод, плитки одного предложения покрывают части другого): берём то, чьи слова на экране покрыты полнее всего
  const fits = LONG_SENTENCES.filter(s => {
    const st = growSteps(s)
    if (st.length !== n || st[k]?.ru !== prompt || st[k]?.prefix !== prefix) return false
    const need = [...stepWords(s, st[k]!.ko)]
    for (const t of have) {
      const i = need.indexOf(t)
      if (i >= 0) need.splice(i, 1)
    }
    return need.length === 0
  })
  return fits.sort((a, b) => stepWords(b, growSteps(b)[k]!.ko).length - stepWords(a, growSteps(a)[k]!.ko).length)[0]!
}

describe('growSteps: ступени предложений', () => {
  it('ступень на каждую часть, слова частей дают всё предложение, у каждой части свой перевод', () => {
    let n = 0
    for (const x of LONG_SENTENCES) {
      const steps = growSteps(x)
      if (!steps.length) continue
      n++
      expect(steps.flatMap(s => stepWords(x, s.ko)), x.ko).toEqual(longWords(x))
      steps.forEach(s => {
        expect(checkLong({ ...x, ko: s.ko }, stepWords(x, s.ko)), x.ko).toBe(true)
        expect(s.ru.length, x.ko).toBeGreaterThan(3)
      })
      expect(steps[0]!.prefix).toBe('')
    }
    expect(n).toBeGreaterThanOrEqual(50)
  })
})

describe('«Собери предложение»: уровень «Растёт»', () => {
  it('идёт по ступеням одного предложения', () => {
    start()
    expect(label()).toMatch(/Растёт · часть 1 из/)
    const n = Number(/из (\d+)/.exec(label())![1])
    for (let k = 0; k < n; k++) {
      expect(label()).toContain('часть ' + (k + 1) + ' из ' + n)
      // у некоторых предложений первые части совпадают (слова и перевод), поэтому предложение определяется заново на каждой ступени
      const x = current()
      const steps = growSteps(x)
      expect(steps.length).toBe(n)
      answer(stepWords(x, steps[k]!.ko))
      expect(document.querySelector('#slots')!.classList.contains('ok'), 'ступень ' + k).toBe(true)
      if (k < n - 1) next()!.click()
    }
  })

  it('перевод в задании это перевод собираемой части, а не всего предложения', () => {
    start()
    const x = current()
    expect(document.querySelector('.prompt')!.textContent).toBe(growSteps(x)[0]!.ru)
  })

  it('на второй части над заданием показана собранная первая', () => {
    start()
    const x = current()
    const steps = growSteps(x)
    const k = 1
    for (let j = 0; j < k; j++) {
      answer(stepWords(x, steps[j]!.ko))
      next()!.click()
    }
    expect(label()).toContain('уже есть: ' + steps[k]!.prefix)
  })
})

describe('подсказка к лишней плитке', () => {
  it('у плитки с неверной частицей нет знака вопроса', () => {
    for (let t = 0; t < 8; t++) {
      start()
      const glosses = [...document.querySelectorAll('#tiles .tile .tg')].map(e => e.textContent)
      expect(glosses.filter(g => g === '?').length).toBe(0)
    }
  })
})
