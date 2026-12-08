// Переходы внутри словаря без перезагрузки страницы (слово → слово, словарь → подборка) серверная часть не видит: сообщаем о них сами.
// Первый заход на страницу учитывает сервер (nitro/middleware/dict-visit.ts), поэтому здесь только последующие.
// Владелец после входа по токену получает метку `own` в cookie: с ней ни сервер, ни этот плагин его заходы не считают и защиту от парсинга к нему не применяют.
// Метку выдаёт сервер (`GET /api/session/own-mark`: подписанная, если на сервере задан `OWN_MARK_SECRET`, иначе прежняя `1`); в одной вкладке спрашиваем один раз.
import { watch } from 'vue'
import type { Pinia } from 'pinia'
import { fetchT } from '@/lib/http'
import { useProgressStore } from '@/stores/progress'

const YEAR = 365 * 24 * 3600

export default defineNuxtPlugin(nuxtApp => {
  const router = useRouter()
  const progress = useProgressStore(nuxtApp.$pinia as Pinia)
  const owner = () => progress.unlocked && !progress.isGuest
  const setMark = async (on: boolean) => {
    if (!on) {
      document.cookie = 'own=; path=/; max-age=0; SameSite=Lax'
      sessionStorage.removeItem('own_mark_asked')
      return
    }
    if (sessionStorage.getItem('own_mark_asked')) return
    try {
      const r = await fetchT('/api/session/own-mark', { headers: { Authorization: `Bearer ${progress.bearer}` } })
      const { mark } = (await r.json()) as { mark?: string }
      if (!r.ok || !mark) return
      document.cookie = `own=${mark}; path=/; max-age=${YEAR}; SameSite=Lax`
      sessionStorage.setItem('own_mark_asked', '1')
    } catch {
      /* сервер не ответил: спросим при следующем заходе, пока остаётся прежняя метка */
    }
  }
  watch(owner, on => void setMark(on), { immediate: true })
  router.afterEach((to, from) => {
    if (!from.matched.length || to.path === from.path || !to.path.startsWith('/dict') || owner()) return
    void fetchT('/dict-visit', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ path: to.path }),
      keepalive: true,
    }).catch(() => undefined)
  })
})
