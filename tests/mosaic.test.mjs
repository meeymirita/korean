import { after, describe, test } from 'node:test'
import assert from 'node:assert/strict'
import { close, load, stubLocalStorage } from './_load.mjs'

stubLocalStorage()
const { layoutMosaic, cropOf } = await load('/src/lib/mosaic.ts')
after(close)

// Девять вертикальных картинок разной формы (ширина / высота), как в Pinterest
const ASPECTS = [1152 / 2048, 736 / 981, 0.5, 1, 735 / 503, 736 / 1019, 736 / 1309, 0.8, 736 / 1308]
const VIEWS = { 'компьютер 16:9': 16 / 9, 'ноутбук 16:10': 1.6, 'планшет 4:3': 4 / 3, 'планшет вертикально': 3 / 4, телефон: 390 / 844 }

describe('стена из картинок (lib/mosaic.ts)', () => {
  test('любое число картинок и любая форма окна: ни зазоров, ни наложений, всё внутри', () => {
    for (const n of [1, 2, 3, 5, 9, 13, 40, 120]) {
      const a = Array.from({ length: n }, (_, i) => [0.5, 0.75, 1, 1.5, 0.6, 0.9][i % 6])
      for (const view of Object.values(VIEWS)) {
        const cells = layoutMosaic(a, view)
        assert.equal(cells.length, n)
        assert.ok(Math.abs(cells.reduce((s, c) => s + c.w * c.h, 0) - 1) < 1e-9, `${n} картинок, ${view}: площадь`)
        for (const c of cells) {
          assert.ok(c.x >= -1e-9 && c.y >= -1e-9 && c.x + c.w <= 1 + 1e-9 && c.y + c.h <= 1 + 1e-9, 'клетка внутри блока')
          assert.ok(c.w > 0 && c.h > 0)
        }
        // наложений нет: для любых двух клеток пересечение по площади ноль
        for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) {
          const p = cells[i], q = cells[j]
          const ox = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x)
          const oy = Math.min(p.y + p.h, q.y + q.h) - Math.max(p.y, q.y)
          assert.ok(ox <= 1e-9 || oy <= 1e-9, `картинки ${i} и ${j} накладываются`)
        }
      }
    }
  })

  test('номера сохраняются, результат по порядку; пусто даёт пусто, одна картинка на весь блок', () => {
    assert.deepEqual(layoutMosaic([], 1.5), [])
    assert.deepEqual(layoutMosaic([0.5], 1.5), [{ i: 0, x: 0, y: 0, w: 1, h: 1 }])
    assert.deepEqual(layoutMosaic(ASPECTS, 16 / 9).map(c => c.i), ASPECTS.map((_, i) => i))
  })

  test('девять картинок подрезаются слабо в любой форме окна (до 15%)', () => {
    for (const [name, view] of Object.entries(VIEWS)) {
      const cells = layoutMosaic(ASPECTS, view)
      const worst = Math.max(...cells.map(c => cropOf(c, ASPECTS[c.i], view)))
      assert.ok(worst < 0.15, `${name}: обрезка ${worst.toFixed(2)}`)
    }
  })

  test('мусорные размеры не ломают расчёт', () => {
    const cells = layoutMosaic([0, NaN, -3, Infinity, 1], 0)
    assert.equal(cells.length, 5)
    assert.ok(cells.every(c => Number.isFinite(c.x + c.y + c.w + c.h)))
  })

  test('результат один и тот же при каждом вызове (сервер и браузер строят одинаково)', () => {
    assert.deepEqual(layoutMosaic(ASPECTS, 16 / 9), layoutMosaic(ASPECTS, 16 / 9))
  })
})
