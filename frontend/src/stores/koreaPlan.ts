import { defineStore } from 'pinia'
import { ref } from 'vue'
import { errText, fetchT } from '@/lib/http'
import type { PlanDoc } from '@/lib/koreaPlan'
import { useProgressStore } from '@/stores/progress'

export interface PlanVersion { at: number; title: string; size: number }

/** «План: Корея»: один JSON с сервера (`GET /api/korea-plan`), прежние версии и загрузка файлом. Его же присылает Claude по токену (`docs/korea-plan.md`). */
export const useKoreaPlanStore = defineStore('koreaPlan', () => {
  const progress = useProgressStore()
  const doc = ref<PlanDoc | null>(null)
  const at = ref<number | null>(null)
  const versions = ref<PlanVersion[]>([])
  const loaded = ref(false)
  /** Курс воны Банка России (₽ за ₩1 000): с сервера, не из JSON. `null`, пока не получен. */
  const rate = ref<{ date: string; rub1000: number; stale?: boolean } | null>(null)

  async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
    let res: Response
    try {
      res = await fetchT(`/api/korea-plan${path}`, { ...init, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${progress.bearer}` } })
    } catch (e) {
      throw new Error(errText(e))
    }
    if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || `ошибка ${res.status}`)
    return res.json() as Promise<T>
  }

  async function load() {
    const r = await call<{ at: number | null; doc: PlanDoc | null }>('')
    doc.value = r.doc
    at.value = r.at
    loaded.value = true
    versions.value = await call<PlanVersion[]>('/versions')
    rate.value = await call<{ date: string; rub1000: number; stale?: boolean } | null>('/rate').catch(() => null)
  }
  /** Новая версия целиком; прежняя остаётся в истории. */
  async function save(body: unknown) {
    await call('', { method: 'POST', body: JSON.stringify(body) })
    await load()
  }
  async function restore(version: number) {
    await call('/restore', { method: 'POST', body: JSON.stringify({ at: version }) })
    await load()
  }
  return { doc, at, versions, loaded, rate, load, save, restore }
})
