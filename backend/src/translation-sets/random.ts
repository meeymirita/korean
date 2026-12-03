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
