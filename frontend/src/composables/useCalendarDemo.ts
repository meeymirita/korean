import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { marathonPlan, taskDone, type MarathonDay } from '@/data/calendarMarathon'
import { errText, fetchT } from '@/lib/http'
import { KNOWN_STREAK, useProgressStore } from '@/stores/progress'
import type { Word } from '@/data/korean/words'
import { useToastStore } from '@/stores/toast'
import {
  STORE_KEY, addDays, dayWords, daySummary, defaultCount, emptyState, keyOf, lessonSchedule, newId, reminderAt, reminderMessage, sanitize, seedDemo, streak,
  type DemoState, type Note, type Reminder, type TaskWork,
} from '@/data/calendarDemo'

/**
 * Состояние демо-календаря: всё лежит в localStorage браузера, на сервер уходит только текст, который отправляют в Telegram
 * (тема «Напоминания», `POST /api/notify/topic`). Первый запуск заполняет тестовыми данными.
 */
export function useCalendarDemo() {
  const progress = useProgressStore()
  const toast = useToastStore()
  const ready = ref(false)
  const today = ref('2000-01-01')
  const state = ref<DemoState>(emptyState())
  const sending = ref(false)

  /** Расписание суббот считается один раз от сегодняшнего дня. */
  const lessons = computed(() => (ready.value ? lessonSchedule(today.value) : []))
  const lessonByDay = computed(() => new Map(lessons.value.map(l => [l.day, l])))

  function load() {
    today.value = keyOf(new Date())
    let s: DemoState | null = null
    try {
      const raw = localStorage.getItem(STORE_KEY)
      if (raw) s = sanitize(JSON.parse(raw))
    } catch {
      /* битые данные: начнём с тестовых */
    }
    state.value = s ?? seedDemo(today.value)
    ready.value = true
    if (!s) persist()
  }
  function persist() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(state.value))
    } catch {
      toast.error('Браузер не даёт сохранить данные демо')
    }
  }
  watch(state, () => ready.value && persist(), { deep: true })

  /* ---------- записи ---------- */
  const notesByDay = computed(() => {
    const m = new Map<string, Note[]>()
    for (const n of state.value.notes) m.set(n.day, [...(m.get(n.day) ?? []), n])
    for (const list of m.values()) list.sort((a, b) => (a.time || '99').localeCompare(b.time || '99'))
    return m
  })
  const remindersByDay = computed(() => {
    const m = new Map<string, Reminder[]>()
    for (const r of state.value.reminders) m.set(r.day, [...(m.get(r.day) ?? []), r])
    for (const list of m.values()) list.sort((a, b) => a.time.localeCompare(b.time))
    return m
  })
  const addNote = (n: Omit<Note, 'id' | 'done'> & { done?: boolean }) => state.value.notes.push({ id: newId(), done: false, ...n })
  const updateNote = (id: string, patch: Partial<Note>) => {
    const n = state.value.notes.find(x => x.id === id)
    if (n) Object.assign(n, patch)
  }
  const removeNote = (id: string) => (state.value.notes = state.value.notes.filter(n => n.id !== id))

  /* ---------- отметки ---------- */
  function toggleMark(day: string, id: string) {
    const cur = state.value.marks[day] ?? []
    state.value.marks[day] = cur.includes(id) ? cur.filter(m => m !== id) : [...cur, id]
  }
  const setMood = (day: string, v: number) => (state.value.mood[day] = state.value.mood[day] === v ? 0 : v)

  /* ---------- слова дня ---------- */
  /** Марафон: у дней с 30 декабря по 9 января свой набор слов (все слова платформы поровну), число и «Перемешать» там не работают. */
  const marathon = computed<MarathonDay[]>(() => marathonPlan())
  const marathonByDay = computed(() => new Map(marathon.value.map(m => [m.day, m])))
  /** Слово считается выученным, если оно выучено в прогрессе платформы (серия верных ответов) или отмечено здесь вручную. */
  const isKnown = (w: Word) => !!state.value.known[w.n] || (progress.data.words[w.k]?.streak ?? 0) >= KNOWN_STREAK
  const countOf = (day: string) => marathonByDay.value.get(day)?.words.length ?? state.value.counts[day] ?? defaultCount(day)
  /** Набор слов дня считается один раз на (день, число слов, соль): перемешивание всего словаря на каждую клетку месяца тормозило бы. */
  const wordsCache = new Map<string, Word[]>()
  const wordsOf = (day: string) => {
    const mar = marathonByDay.value.get(day)?.words
    if (mar) return mar
    const count = countOf(day)
    const salt = state.value.salts[day] ?? 0
    const key = `${day}:${count}:${salt}`
    let list = wordsCache.get(key)
    if (!list) wordsCache.set(key, (list = dayWords(day, count, salt)))
    return list
  }
  const knownOf = (day: string) => wordsOf(day).filter(isKnown).length
  function toggleKnown(n: number) {
    if (state.value.known[n]) delete state.value.known[n]
    else state.value.known[n] = true
  }
  const reshuffle = (day: string) => (state.value.salts[day] = (state.value.salts[day] ?? 0) + 1)
  function addStat(day: string, total: number, ok: number) {
    const cur = state.value.stats[day] ?? { total: 0, ok: 0 }
    state.value.stats[day] = { total: cur.total + total, ok: cur.ok + ok }
    const marks = state.value.marks[day] ?? []
    if (!marks.includes('study')) state.value.marks[day] = [...marks, 'study']
  }

  /* ---------- Telegram ---------- */
  const addReminder = (r: Omit<Reminder, 'id' | 'sent'>) => state.value.reminders.push({ id: newId(), sent: false, ...r })
  const removeReminder = (id: string) => (state.value.reminders = state.value.reminders.filter(r => r.id !== id))

  /** Отправка текста в тему «Напоминания»; возвращает true, если Telegram принял. */
  async function sendText(text: string): Promise<boolean> {
    if (sending.value) return false
    sending.value = true
    try {
      const res = await fetchT('/api/notify/topic', {
        method: 'POST',
        headers: { Authorization: `Bearer ${progress.bearer}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: 'remind', text }),
      })
      if (!res.ok) {
        toast.error(res.status === 401 || res.status === 403 ? 'Отправка в Telegram доступна только владельцу после входа' : `Ошибка сервера ${res.status}`)
        return false
      }
      const body = (await res.json()) as { ok: boolean; message: string }
      if (!body.ok) {
        toast.error(body.message || 'Telegram не принял сообщение')
        return false
      }
      return true
    } catch (e) {
      toast.error(errText(e))
      return false
    } finally {
      sending.value = false
    }
  }
  async function sendReminder(r: Reminder): Promise<boolean> {
    const ok = await sendText(reminderMessage(r, lessonByDay.value.get(r.day)))
    if (ok) {
      r.sent = true
      r.sentAt = Date.now()
      toast.ok('Напоминание ушло в Telegram')
    }
    return ok
  }
  async function sendSummary(day: string): Promise<boolean> {
    const ok = await sendText(daySummary(state.value, day, lessonByDay.value.get(day), countOf(day)))
    if (ok) toast.ok('План дня ушёл в Telegram')
    return ok
  }

  /** Пока страница открыта и включена отправка, раз в 20 секунд отправляются созревшие напоминания (не старше часа). */
  let timer: ReturnType<typeof setInterval> | undefined
  onMounted(() => {
    timer = setInterval(() => {
      if (!ready.value || !state.value.autoSend || sending.value) return
      const now = Date.now()
      const due = state.value.reminders.find(r => !r.sent && reminderAt(r) <= now && now - reminderAt(r) < 3_600_000)
      if (due) {
        // не вышло: отправка выключается, иначе ошибка повторялась бы каждые 20 секунд
        void sendReminder(due).then(ok => {
          if (!ok) state.value.autoSend = false
        })
      }
    }, 20_000)
  })
  onBeforeUnmount(() => clearInterval(timer))

  /* ---------- марафон ---------- */
  function toggleTask(id: string, day: string) {
    const cur = state.value.marathon[day] ?? []
    state.value.marathon[day] = cur.includes(id) ? cur.filter(x => x !== id) : [...cur, id]
    const m = marathonByDay.value.get(day)
    if (m && state.value.marathon[day]!.length && !(state.value.marks[day] ?? []).includes('study')) state.value.marks[day] = [...(state.value.marks[day] ?? []), 'study']
  }
  const NO_WORK: TaskWork = { answer: '', verdict: '', checked: false }
  const workOf = (id: string): TaskWork => state.value.work[id] ?? NO_WORK
  const setWork = (id: string, patch: Partial<TaskWork>) => (state.value.work[id] = { ...workOf(id), ...patch })
  /** «Проверено в Claude» заодно отмечает дело сделанным; снятие проверки само дело не снимает. */
  function setChecked(id: string, day: string, v: boolean) {
    setWork(id, { checked: v })
    if (v && !(state.value.marathon[day] ?? []).includes(id)) toggleTask(id, day)
  }
  const marathonDone = computed(() => marathon.value.reduce((s, m) => s + taskDone(state.value.marathon, m), 0))
  const marathonTotal = computed(() => marathon.value.reduce((s, m) => s + m.tasks.length, 0))
  /** Слова всех дней марафона до указанного дня включительно, которые ещё не выучены (для «Повторить всё до сегодня»). */
  function unknownUntil(day: string) {
    return marathon.value.filter(m => m.day <= day).flatMap(m => m.words).filter(w => !isKnown(w))
  }
  /* ---------- данные ---------- */
  function resetDemo() {
    state.value = seedDemo(today.value)
  }
  function exportJson(): string {
    return JSON.stringify(state.value, null, 2)
  }
  function importJson(text: string): boolean {
    try {
      const s = sanitize(JSON.parse(text))
      if (!s) return false
      state.value = s
      return true
    } catch {
      return false
    }
  }

  const stats = computed(() => {
    const s = state.value
    const upcoming = lessons.value.find(l => l.day >= today.value)
    return {
      streak: streak(s, today.value),
      knownTotal: Object.keys(s.known).length,
      pending: s.reminders.filter(r => !r.sent).length,
      notesOpen: s.notes.filter(n => !n.done && n.day >= today.value).length,
      next: upcoming ?? null,
      weekStudied: Array.from({ length: 7 }, (_, i) => addDays(today.value, -i)).filter(k => (s.marks[k] ?? []).some(m => m === 'study' || m === 'lesson')).length,
    }
  })

  return {
    marathon, marathonByDay, workOf, setWork, setChecked, marathonDone, marathonTotal, toggleTask, unknownUntil,
    ready, today, state, sending, lessons, lessonByDay, load, notesByDay, remindersByDay, addNote, updateNote, removeNote, toggleMark, setMood,
    countOf, wordsOf, isKnown, knownOf, toggleKnown, reshuffle, addStat, addReminder, removeReminder, sendText, sendReminder, sendSummary, resetDemo, exportJson, importJson, stats,
  }
}
