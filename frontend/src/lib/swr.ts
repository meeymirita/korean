/**
 * «Сразу из запомненного, свежее в фоне» для закрытых страниц, которые берут данные у сервера: последний ответ лежит в `localStorage`,
 * при повторном заходе страница рисуется из него без «Загружаю…», а ответ сервера приходит следом и заменяет показанное.
 * Только для данных владельца, которые сервер в любой момент отдаёт заново; ссылки с подписью держи не дольше суток (подпись живёт минимум сутки).
 */
const PREFIX = 'swr_'
/** слишком большой ответ не кладём: хранилище браузера невелико */
const MAX_CHARS = 2_000_000

/** Запомненный ответ, не старше `hours` часов, или `null` (в том числе на сервере и без хранилища). */
export function swrRead<T>(name: string, hours = 6): T | null {
  if (typeof localStorage === 'undefined') return null
  try {
    const c = JSON.parse(localStorage.getItem(PREFIX + name) ?? 'null') as { at: number; data: T } | null
    return c && Date.now() - c.at < hours * 3600_000 ? c.data : null
  } catch {
    return null
  }
}

/** Запомнить ответ сервера. */
export function swrWrite(name: string, data: unknown): void {
  if (typeof localStorage === 'undefined') return
  try {
    const raw = JSON.stringify({ at: Date.now(), data })
    if (raw.length < MAX_CHARS) localStorage.setItem(PREFIX + name, raw)
  } catch {
    /* хранилище полно или недоступно: без запоминания */
  }
}
