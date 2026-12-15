<script setup lang="ts">
// Заметки владельца под графиком уроков: одно поле на книгу, сохраняется само через секунду после последней буквы (сервер: /api/book-notes, `meta.book_notes_v1`)
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { errText, fetchT } from '@/lib/http'
import { useProgressStore } from '@/stores/progress'
import { useToastStore } from '@/stores/toast'

const props = defineProps<{ book: string }>()
const progress = useProgressStore()
const toast = useToastStore()

const MAX = 8000
/** гость ничего не сохраняет: поле для него отключено */
const canSave = computed(() => progress.unlocked && !progress.isGuest)
const headers = () => ({ 'Content-Type': 'application/json', Authorization: `Bearer ${progress.bearer}` })

interface Note { text: string; at: number }
/** то, что лежит на сервере (по книгам), и то, что набрано сейчас */
const saved = ref<Record<string, Note>>({})
const draft = ref<Record<string, string>>({})
const state = ref<'' | 'wait' | 'saving' | 'error'>('')
const loaded = ref(false)
let timer: ReturnType<typeof setTimeout> | undefined
/** книга, для которой ждёт сохранение (при смене вкладки сохраняем сразу, а не теряем) */
let pending = ''

const text = computed({
  get: () => draft.value[props.book] ?? saved.value[props.book]?.text ?? '',
  set: v => {
    draft.value = { ...draft.value, [props.book]: v }
    pending = props.book
    state.value = 'wait'
    clearTimeout(timer)
    timer = setTimeout(flush, 1000)
  },
})
const at = computed(() => saved.value[props.book]?.at)
const stamp = computed(() => {
  if (!at.value) return ''
  const d = new Date(at.value)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`
})

async function flush() {
  clearTimeout(timer)
  const book = pending
  if (!book || !canSave.value) return
  pending = ''
  const body = draft.value[book] ?? ''
  state.value = 'saving'
  try {
    const res = await fetchT(`/api/book-notes/${book}`, { method: 'PUT', headers: headers(), body: JSON.stringify({ text: body }) })
    if (!res.ok) throw new Error(String(res.status))
    saved.value = (await res.json()) as Record<string, Note>
    state.value = ''
  } catch (e) {
    state.value = 'error'
    toast.error(errText(e) || 'Не удалось сохранить заметку')
  }
}

onMounted(async () => {
  if (!canSave.value) return
  try {
    const res = await fetchT('/api/book-notes', { headers: headers() })
    if (res.ok) saved.value = (await res.json()) as Record<string, Note>
  } catch {
    /* сервер не ответил: поле останется пустым, набранное сохранится при следующей попытке */
  }
  loaded.value = true
})
// смена книги: то, что ждало сохранения, уходит сразу
watch(() => props.book, () => { if (pending && pending !== props.book) void flush() })
onBeforeUnmount(() => { if (pending) void flush() })
</script>

<template>
  <section class="bn" aria-label="Заметки к книге">
    <div class="bn-head">
      <h4>Заметки к книге {{ book }}</h4>
      <small v-if="state === 'saving'">сохраняю…</small>
      <small v-else-if="state === 'wait'">набрано, сохранится само</small>
      <small v-else-if="state === 'error'" class="err">не сохранилось, попробуй ещё раз</small>
      <small v-else-if="stamp">сохранено {{ stamp }}</small>
    </div>
    <textarea
      v-model="text"
      class="bn-area"
      rows="5"
      :maxlength="MAX"
      :disabled="!canSave"
      placeholder="Что случилось на уроке, какой урок отменили, что хочется запомнить…"
      aria-label="Заметка"
      @blur="flush"
    ></textarea>
    <div class="bn-foot"><span v-if="!canSave">Записывать заметки можно после входа по токену владельца.</span><span class="bn-count">{{ text.length }} / {{ MAX }}</span></div>
  </section>
</template>

<style scoped>
.bn { margin-top: 22px; padding: 14px 16px; border: 1px solid rgba(214, 77, 169, .22); border-radius: 18px; background: linear-gradient(100deg, rgba(255, 244, 250, .85), rgba(240, 246, 255, .85)); }
.bn-head { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 6px 12px; margin-bottom: 8px; }
.bn-head h4 { margin: 0; font-size: 15px; font-weight: 700; }
.bn-head small { color: var(--muted); font-size: 12.5px; }
.bn-head small.err { color: #b4452f; }
.bn-area { width: 100%; box-sizing: border-box; min-height: 110px; resize: vertical; padding: 10px 12px; border: 1px solid var(--line); border-radius: 12px; background: rgba(255, 255, 255, .9); color: inherit; font: inherit; font-size: 14px; line-height: 1.5; }
.bn-area:focus-visible { outline: 2px solid var(--accent); outline-offset: 1px; }
.bn-foot { display: flex; justify-content: space-between; gap: 10px; margin-top: 6px; color: var(--muted); font-size: 12px; }
.bn-count { margin-left: auto; font-variant-numeric: tabular-nums; }
</style>
