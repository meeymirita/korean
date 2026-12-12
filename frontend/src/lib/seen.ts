/**
 * «Читал последний раз» (`settings.read`): когда ты открывал карточку грамматики (`g:<id>`) или читал карточку культуры (`c:<id>`).
 * Значение это время в миллисекундах. Вид ключа и лимит продублированы на сервере (`READ_KEY`, `MAX_READ` в `backend/src/progress/progress.service.ts`):
 * менять в обоих, тест `tests/seen.test.mjs` сверяет.
 */
export type SeenKind = 'g' | 'c'

export const READ_KEY_RE = /^[gc]:[a-zA-Z0-9_-]{1,40}$/
/** Сколько отметок хранится (самые старые отбрасываются). */
export const MAX_READ = 300
/** Повторное открытие в пределах часа отметку не обновляет: не шлём на сервер лишнего. */
export const SEEN_THROTTLE_MS = 60 * 60 * 1000

export const seenKey = (kind: SeenKind, id: string) => `${kind}:${id}`

/** Очистка: только верные ключи со временем, не больше `MAX_READ` самых свежих. */
export function cleanRead(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const rows = Object.entries(raw as Record<string, unknown>).filter(
    (e): e is [string, number] => READ_KEY_RE.test(e[0]) && typeof e[1] === 'number' && Number.isInteger(e[1]) && e[1] > 0 && e[1] < 1e14,
  )
  return Object.fromEntries(rows.sort((a, b) => b[1] - a[1]).slice(0, MAX_READ))
}

const DAY = 86_400_000
const startOfDay = (t: number) => {
  const d = new Date(t)
  d.setHours(0, 0, 0, 0)
  return d.getTime()
}

/** «сегодня», «вчера», «3 дня назад», «2 недели назад», «2 месяца назад». */
export function seenLabel(at: number, now = Date.now()): string {
  const days = Math.max(0, Math.round((startOfDay(now) - startOfDay(at)) / DAY))
  if (days === 0) return 'сегодня'
  if (days === 1) return 'вчера'
  const plural = (n: number, one: string, few: string, many: string) => {
    const m10 = n % 10
    const m100 = n % 100
    return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many
  }
  if (days < 14) return `${days} ${plural(days, 'день', 'дня', 'дней')} назад`
  if (days < 60) {
    const w = Math.floor(days / 7)
    return `${w} ${plural(w, 'неделю', 'недели', 'недель')} назад`
  }
  const m = Math.floor(days / 30)
  return `${m} ${plural(m, 'месяц', 'месяца', 'месяцев')} назад`
}
