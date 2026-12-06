import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { useProgressStore } from '@/stores/progress'
import { errText, fetchT } from '@/lib/http'

/** запись истории закрепления: когда, какая тема, сколько верных из скольких заданий */
export interface KguAttempt {
  at: number
  id: string
  right: number
  total: number
}

/** с какой доли верных тема отмечается «пройдено» сама */
export const KGU_PASS = 0.8

/** Отметки «пройдено» и история закрепления тем учебника (`/korean/kgu`): живут на сервере (`/api/kgu/state`), только владелец. */
export const useKguStore = defineStore('kgu', () => {
  const progress = useProgressStore()
  const done = ref<Record<string, number>>({})
  const history = ref<KguAttempt[]>([])
  const loaded = ref(false)
  const error = ref('')
  const headers = (json = false) => ({ Authorization: `Bearer ${progress.bearer}`, ...(json ? { 'Content-Type': 'application/json' } : {}) })

  async function load() {
    try {
      const res = await fetchT('/api/kgu/state', { headers: headers() })
      if (!res.ok) throw new Error(`ошибка сервера ${res.status}`)
      const s = (await res.json()) as { done: Record<string, number>; history: KguAttempt[] }
      done.value = s.done
      history.value = s.history
      error.value = ''
    } catch (e) {
      error.value = errText(e)
    } finally {
      loaded.value = true
    }
  }

  async function save() {
    try {
      const res = await fetchT('/api/kgu/state', { method: 'PUT', headers: headers(true), body: JSON.stringify({ done: done.value, history: history.value }) })
      if (!res.ok) throw new Error(`ошибка сервера ${res.status}`)
      error.value = ''
    } catch (e) {
      error.value = errText(e)
    }
  }

  const isDone = (id: string) => id in done.value

  function toggle(id: string) {
    const { [id]: gone, ...rest } = done.value
    done.value = gone === undefined ? { ...rest, [id]: Date.now() } : rest
    return save()
  }

  /** Конец попытки: пишется в историю; хватило верных ответов: тема отмечается пройденной (уже отмеченная остаётся). */
  function addAttempt(id: string, right: number, total: number) {
    const at = Date.now()
    history.value = [...history.value, { at, id, right, total }].slice(-500)
    if (total > 0 && right / total >= KGU_PASS && !isDone(id)) done.value = { ...done.value, [id]: at }
    return save()
  }

  /** уроки по темам грамматики (`lsn-…`, `lessons.ts`) лежат в том же состоянии, но к темам учебника не относятся */
  const isLesson = (id: string) => id.startsWith('lsn-')
  const count = computed(() => Object.keys(done.value).filter(id => !isLesson(id)).length)
  const recent = computed(() => [...history.value].reverse().filter(h => !isLesson(h.id)))
  return { done, history, loaded, error, load, isDone, toggle, addAttempt, count, recent }
})
