import { describe, expect, it, vi } from 'vitest'
import { boot, closeHelp } from './game-helpers'

// Режимы «Где находится?», «Который час?» и «Малые правила» (отдельный файл: игровые тесты в одном файле упираются в память).
const opts = () => [...document.querySelectorAll<HTMLButtonElement>('#opts .opt')]
const optText = (b: Element) => (b.querySelector('.t')?.textContent ?? '').trim()
const next = () => (document.querySelector('#nextBtn') as HTMLButtonElement).click()

/** Зерно: набор заданий в тесте один и тот же. Без него проверка «встретилась частица» мигала: с другим зерном частица 부터 или 에 иногда не попадала в 200 заданий (в CI красный прогон). Поменялся генератор и тест красный: подбери другое зерно. */
const SEED = 20261211

/** Случайное с зерном (mulberry32). */
function seeded(seed: number) {
  let a = seed
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Отвечает n раз: варианты не повторяются, верный один; возвращает верные ответы. */
function play(mode: string, n: number) {
  const random = vi.spyOn(Math, 'random').mockImplementation(seeded(SEED))
  try {
    return playOn(mode, n)
  } finally {
    random.mockRestore()
  }
}

function playOn(mode: string, n: number) {
  boot({ mode: () => mode })
  closeHelp()
  const rights: string[] = []
  for (let i = 0; i < n; i++) {
    const texts = opts().map(optText)
    expect(texts.length, `${mode}: вариантов`).toBeGreaterThanOrEqual(3)
    expect(new Set(texts).size, `${mode}: варианты не повторяются`).toBe(texts.length)
    opts()[0]!.click()
    expect(document.querySelectorAll('#opts .opt.ok').length, `${mode}: верный один`).toBe(1)
    rights.push(optText(document.querySelector('#opts .opt.ok')!))
    next()
  }
  return rights
}

describe('режим «Где находится?»', () => {
  it('верный ответ: слово положения или 에 / 에서', () => {
    const r = play('pos', 160)
    // простые задания: слово положения или 에 / 에서; сложные (около 70%): фраза «<место> <слово положения>에»
    for (const x of r) expect(x).toMatch(/^(앞|뒤|옆|위|아래|안|밖|에|에서|\S+ (앞|뒤|옆|위|아래)에)$/)
    expect(r.filter(x => x.includes(' ')).length, 'сложных заданий больше половины').toBeGreaterThan(80)
    expect(r, '에서').toContain('에서')
    expect(r.filter(x => !x.includes(' ') && x !== '에서').length, 'есть и простые слова положения').toBeGreaterThan(5)
  })
})

describe('режим «Который час?»', () => {
  it('время читается двумя наборами чисел, частицы 부터 / 까지 / 에', () => {
    const r = play('clock', 200)
    const times = r.filter(x => / 시 /.test(x))
    expect(times.length).toBeGreaterThan(30)
    // сложные задания: сложить время, сосчитать минуты между двумя временами, найти раннее
    expect(r.filter(x => /^[가-힣]+ 분$/.test(x)).length, 'минуты между временами').toBeGreaterThan(5)
    // час исконным числом, минуты китайским: «일 시», «칠 시» (китайский час) и «열 분» (исконные минуты) в верных ответах недопустимы
    for (const t of times) {
      expect(t).toMatch(/^(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|열한|열두) 시 /)
      expect(t).not.toMatch(/(다섯|열|스무|마흔|쉰)\S* 분$/)
    }
    for (const x of ['부터', '까지', '에']) expect(r, x).toContain(x)
    expect(r.filter(x => x === '부터' || x === '까지' || x === '에').length, 'простые задания не больше трети').toBeLessThan(80)
  })
})

describe('режим «Малые правила»', () => {
  it('верный ответ один из пяти тем', () => {
    const r = play('small', 150)
    for (const x of ['안', '은', '이', '주세요', '저는', '제가', '의', '제']) expect(r, x).toContain(x)
  })
})
