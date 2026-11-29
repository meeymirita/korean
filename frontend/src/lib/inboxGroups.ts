// Группировка записей «Входящих» (слова, предложения, пачки материалов) по месяцам и неделям для сворачивания и «отметить всё за неделю / месяц».
// Время местное, неделя с понедельника. Новое сверху: и группы, и записи внутри них.

export interface WeekGroup<T> {
  /** Понедельник недели: `ГГГГ-ММ-ДД` */
  key: string
  label: string
  items: T[]
}
export interface MonthGroup<T> {
  /** `ГГГГ-ММ` */
  key: string
  label: string
  items: T[]
  weeks: WeekGroup<T>[]
}

const pad = (n: number) => String(n).padStart(2, '0')
const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const monthKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`

/** Понедельник той недели, в которую попадает момент `ms` (полночь по местному времени). */
export function mondayOf(ms: number): Date {
  const d = new Date(ms)
  const m = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  m.setDate(m.getDate() - ((m.getDay() + 6) % 7))
  return m
}

const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']
const SHORT = ['янв.', 'февр.', 'марта', 'апр.', 'мая', 'июня', 'июля', 'авг.', 'сент.', 'окт.', 'нояб.', 'дек.']

/** «23–29 нояб.» или «30 нояб. – 6 дек.» */
export function weekLabel(monday: Date): string {
  const end = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + 6)
  const a = `${monday.getDate()}`
  const b = `${end.getDate()} ${SHORT[end.getMonth()]}`
  return monday.getMonth() === end.getMonth() ? `${a}–${b}` : `${a} ${SHORT[monday.getMonth()]} – ${b}`
}

export function groupByMonthWeek<T>(items: readonly T[], dateOf: (t: T) => number): MonthGroup<T>[] {
  const sorted = [...items].sort((x, y) => dateOf(y) - dateOf(x))
  const months = new Map<string, MonthGroup<T>>()
  for (const it of sorted) {
    const d = new Date(dateOf(it))
    const mk = monthKey(d)
    let m = months.get(mk)
    if (!m) {
      m = { key: mk, label: `${MONTHS[d.getMonth()]![0]!.toUpperCase()}${MONTHS[d.getMonth()]!.slice(1)} ${d.getFullYear()}`, items: [], weeks: [] }
      months.set(mk, m)
    }
    m.items.push(it)
    const mon = mondayOf(dateOf(it))
    const wk = dayKey(mon)
    let w = m.weeks.find(x => x.key === wk)
    if (!w) {
      w = { key: wk, label: weekLabel(mon), items: [] }
      m.weeks.push(w)
    }
    w.items.push(it)
  }
  return [...months.values()]
}
