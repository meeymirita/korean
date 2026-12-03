/** Случайный набор из всего пула: сначала случайная грамматика, потом случайный уровень, потом случайное предложение, чтобы длинные уровни и поздние грамматики не тонули среди тысяч коротких. */
export interface RandomRow {
  id: string
  ru: string
  g: string
  l: number
}

export function pickRandom<T extends RandomRow>(rows: T[], count: number, rand: () => number = Math.random): T[] {
  const cells = new Map<string, Map<number, T[]>>()
  for (const r of rows) {
    const levels = cells.get(r.g) ?? new Map<number, T[]>()
    levels.set(r.l, [...(levels.get(r.l) ?? []), r])
    cells.set(r.g, levels)
  }
  const at = (n: number) => Math.floor(rand() * n)
  const out: T[] = []
  while (out.length < count && cells.size) {
    const g = [...cells.keys()][at(cells.size)]!
    const levels = cells.get(g)!
    const l = [...levels.keys()][at(levels.size)]!
    const list = levels.get(l)!
    out.push(list.splice(at(list.length), 1)[0]!)
    if (!list.length) levels.delete(l)
    if (!levels.size) cells.delete(g)
  }
  return out
}

/** Ключ для сравнения русских предложений: без регистра, ё, концевых знаков и лишних пробелов. */
export const ruKey = (ru: string) => ru.toLowerCase().replace(/ё/g, 'е').replace(/[.!?…\s]+$/g, '').replace(/\s+/g, ' ').trim()

/** Одно русское предложение, одна строка пула: остальные корейские варианты уходят в `alt` (в ключе они тоже верные). Исходные строки не меняются. */
export function mergeByRu<T extends { ru: string; ko: string; alt?: string[] }>(rows: T[]): T[] {
  const byRu = new Map<string, T>()
  const out: T[] = []
  for (const r of rows) {
    const first = byRu.get(ruKey(r.ru))
    if (!first) {
      const copy = { ...r, alt: undefined as string[] | undefined }
      delete copy.alt
      byRu.set(ruKey(r.ru), copy)
      out.push(copy)
    } else if (first.ko !== r.ko && !first.alt?.includes(r.ko)) first.alt = [...(first.alt ?? []), r.ko]
  }
  return out
}
