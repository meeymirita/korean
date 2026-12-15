/**
 * Стена из картинок без зазоров (как коллаж в Pinterest, но ровно по размеру страницы): считает, где лежит каждая картинка.
 * Порядок картинок сохраняется. Картинки складываются либо рядами, либо столбцами: берётся тот вариант, где картинки меньше всего
 * приходится обрезать (`object-fit: cover`). Все числа в долях контейнера (0..1), поэтому подходят для любого размера.
 */
export interface MosaicCell {
  /** номер картинки в исходном списке */
  i: number
  x: number
  y: number
  w: number
  h: number
}

interface Plan {
  cells: MosaicCell[]
  /** во сколько раз форма картинок в стене отличается от своей (1 = без обрезки); в логарифме, 0 = идеально */
  cost: number
}

/** Делит список на `rows` подряд идущих частей, у которых суммы близки друг к другу (минимум наибольшей суммы). */
function split(a: number[], rows: number): number[][] {
  const n = a.length
  const pre = [0, ...a.reduce<number[]>((s, v) => (s.push((s.at(-1) ?? 0) + v), s), [])]
  // best[r][j]: наименьшая «наибольшая сумма», если первые j картинок разложены на r рядов
  const best = Array.from({ length: rows + 1 }, () => Array<number>(n + 1).fill(Infinity))
  const cut = Array.from({ length: rows + 1 }, () => Array<number>(n + 1).fill(0))
  best[0]![0] = 0
  for (let r = 1; r <= rows; r++) {
    for (let j = r; j <= n; j++) {
      for (let k = r - 1; k < j; k++) {
        const v = Math.max(best[r - 1]![k]!, pre[j]! - pre[k]!)
        if (v < best[r]![j]!) {
          best[r]![j] = v
          cut[r]![j] = k
        }
      }
    }
  }
  const out: number[][] = []
  for (let r = rows, j = n; r > 0; r--) {
    const k = cut[r]![j]!
    out.unshift(Array.from({ length: j - k }, (_, t) => k + t))
    j = k
  }
  return out
}

/** Ряды: контейнер шире своей высоты в `view` раз (view = ширина / высота). */
function byRows(a: number[], view: number): Plan {
  let best: Plan | null = null
  for (let rows = 1; rows <= Math.min(a.length, 12); rows++) {
    const parts = split(a, rows)
    const sums = parts.map(p => p.reduce((s, i) => s + a[i]!, 0))
    // при ширине view ряд из картинок с суммой пропорций A имеет высоту view / A; все ряды вместе должны дать высоту 1
    const total = sums.reduce((s, A) => s + view / A, 0)
    const cost = Math.abs(Math.log(total))
    if (best && cost >= best.cost) continue
    const cells: MosaicCell[] = []
    let y = 0
    parts.forEach((p, r) => {
      const h = view / sums[r]! / total
      let x = 0
      for (const i of p) {
        const w = a[i]! / sums[r]!
        cells.push({ i, x, y, w, h })
        x += w
      }
      y += h
    })
    best = { cells, cost }
  }
  return best!
}

/** Столбцы: то же самое, повернув стену на бок (пропорции и контейнер переворачиваются). */
function byColumns(a: number[], view: number): Plan {
  const p = byRows(a.map(v => 1 / v), 1 / view)
  return { cost: p.cost, cells: p.cells.map(c => ({ i: c.i, x: c.y, y: c.x, w: c.h, h: c.w })) }
}

/** Заметный перевес столбцов: стена из столбцов выглядит как Pinterest, поэтому при почти равной обрезке берём её. */
const COLUMN_BIAS = 0.06

/**
 * Раскладка стены. `aspects` это ширина / высота каждой картинки, `view` это ширина / высота контейнера.
 * Результат отсортирован по номеру картинки; площади клеток дают ровно 1 (ни зазоров, ни наложений).
 */
export function layoutMosaic(aspects: number[], view: number): MosaicCell[] {
  if (!aspects.length) return []
  const a = aspects.map(v => (Number.isFinite(v) && v > 0 ? v : 1))
  const v = Number.isFinite(view) && view > 0 ? view : 1
  if (a.length === 1) return [{ i: 0, x: 0, y: 0, w: 1, h: 1 }]
  const rows = byRows(a, v)
  const cols = byColumns(a, v)
  const pick = cols.cost <= rows.cost + COLUMN_BIAS ? cols : rows
  return [...pick.cells].sort((p, q) => p.i - q.i)
}

/** На сколько обрезается картинка в клетке: 0 нет, 0.3 это треть (для проверки и подсказок). */
export function cropOf(cell: MosaicCell, aspect: number, view: number): number {
  const shown = (cell.w * view) / cell.h
  return 1 - Math.min(shown, aspect) / Math.max(shown, aspect)
}
