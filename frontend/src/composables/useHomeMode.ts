/**
 * Режим главной `/`: «только картинка и кнопка „Войти“» (`GET /api/home-mode`, меняет владелец в «Настройках»).
 * Грузится при отрисовке на сервере, поэтому посетитель сразу видит нужный вид, без мигания.
 */
export interface HomeMode {
  /** включён ли режим */
  minimal: boolean
  /** загруженная картинка; пусто: показывается исходная картинка главной */
  src: string
}

/** Ключ запроса: по нему «Настройки» просят главную перечитать режим (`refreshNuxtData`) */
export const HOME_MODE_KEY = 'home-mode'
export const OFF: HomeMode = { minimal: false, src: '' }

/** Приводит ответ сервера к виду `HomeMode`: мусор и чужие поля отбрасываются. */
export function toHomeMode(raw: unknown): HomeMode {
  const r = raw as Partial<HomeMode> | null
  return { minimal: r?.minimal === true, src: typeof r?.src === 'string' && r.src.startsWith('/api/site-images/file/') ? r.src : '' }
}

export async function useHomeMode() {
  const config = useRuntimeConfig()
  // короткий таймаут: главная это входная дверь, она не должна ждать медленный сервер
  const { data } = await useFetch<HomeMode>('/api/home-mode', {
    key: HOME_MODE_KEY,
    baseURL: import.meta.server ? config.apiBase : undefined,
    timeout: 3_000,
    default: () => ({ ...OFF }),
    transform: toHomeMode,
  })
  return computed(() => data.value ?? OFF)
}
