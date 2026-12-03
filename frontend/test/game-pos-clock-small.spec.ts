import { describe, expect, it } from 'vitest'
import { boot, closeHelp } from './game-helpers'

// Режимы «Где находится?», «Который час?» и «Малые правила» (отдельный файл: игровые тесты в одном файле упираются в память).
const opts = () => [...document.querySelectorAll<HTMLButtonElement>('#opts .opt')]
const optText = (b: Element) => (b.querySelector('.t')?.textContent ?? '').trim()
const next = () => (document.querySelector('#nextBtn') as HTMLButtonElement).click()

/** Отвечает n раз: варианты не повторяются, верный один; возвращает верные ответы. */
function play(mode: string, n: number) {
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
    const r = play('pos', 120)
    for (const x of r) expect(['앞', '뒤', '옆', '위', '아래', '안', '밖', '에', '에서']).toContain(x)
    for (const x of ['위', '뒤', '에서']) expect(r, x).toContain(x)
  })
})

describe('режим «Который час?»', () => {
  it('время читается двумя наборами чисел, частицы 부터 / 까지 / 에', () => {
    const r = play('clock', 150)
    const times = r.filter(x => / 시 /.test(x))
    expect(times.length).toBeGreaterThan(30)
    // час исконным числом, минуты китайским: «일 시», «칠 시» (китайский час) и «열 분» (исконные минуты) в верных ответах недопустимы
    for (const t of times) {
      expect(t).toMatch(/^(한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|열한|열두) 시 /)
      expect(t).not.toMatch(/(다섯|열|스무|마흔|쉰)\S* 분$/)
    }
    for (const x of ['부터', '까지', '에']) expect(r, x).toContain(x)
  })
})

describe('режим «Малые правила»', () => {
  it('верный ответ один из пяти тем', () => {
    const r = play('small', 150)
    for (const x of ['안', '은', '이', '주세요', '저는', '제가', '의', '제']) expect(r, x).toContain(x)
  })
})
