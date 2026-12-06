<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { KGU_SPLIT } from '@/data/korean/kgu'
import { useProgressStore } from '@/stores/progress'
import { LONG_TIMEOUT, errText, fetchT } from '@/lib/http'

/**
 * Панель справа: вся книга лентой (все загруженные страницы по порядку). Нажатие на тему в списке слева переносит к её странице (`goTo`).
 * Картинки грузятся, когда страница подъезжает к экрану; пока страница не загружена, на её месте рамка нужной высоты, поэтому перенос точный.
 * Ширину меняет ручка слева, как в карточке грамматики: доля ширины окна, двойной щелчок возвращает как было.
 */
const props = defineProps<{ pages: number[]; open: boolean; split: number; dragging: boolean }>()
const emit = defineEmits<{ 'update:open': [boolean]; 'update:split': [number]; 'update:dragging': [boolean] }>()

const progress = useProgressStore()
const urls = ref<Record<number, string>>({})
const failed = ref<Record<number, string>>({})
const body = ref<HTMLElement | null>(null)
/** страница, которая сейчас у верхнего края ленты */
const current = ref<number | null>(null)
/** тема, к которой перешли последней */
const topic = ref('')
let io: IntersectionObserver | null = null
const asked = new Set<number>()
/** поле «к странице»: номер и подсказка, если такой страницы нет */
const jump = ref('')
const jumpNote = ref('')

/**
 * blob-адреса: <img> не умеет слать токен, страницы запрашиваются с заголовком.
 * Не больше 3 загрузок разом (при быстрой прокрутке Диск отвечал отказом), сбой повторяется сам до трёх раз, потом страницу можно нажать и загрузить снова.
 */
const MAX_PARALLEL = 3
const RETRIES = 2
const queue: number[] = []
let running = 0
function load(n: number) {
  if (asked.has(n) || queue.includes(n)) return
  asked.add(n)
  queue.push(n)
  pump()
}
function pump() {
  while (running < MAX_PARALLEL && queue.length) {
    const n = queue.shift()!
    running++
    void fetchPage(n).finally(() => {
      running--
      pump()
    })
  }
}
async function fetchPage(n: number) {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetchT(`/api/kgu/pages/${n}`, { headers: { Authorization: `Bearer ${progress.bearer}` } }, LONG_TIMEOUT)
      if (res.status === 404) {
        failed.value = { ...failed.value, [n]: 'страница ещё не загружена' }
        return
      }
      if (!res.ok) throw new Error(`ошибка ${res.status}`)
      // сначала дожидаемся картинки, потом дописываем в список: иначе параллельные загрузки затирают друг друга (старый снимок списка)
      const url = URL.createObjectURL(await res.blob())
      if (gone) return void URL.revokeObjectURL(url)
      urls.value = { ...urls.value, [n]: url }
      if (failed.value[n]) failed.value = Object.fromEntries(Object.entries(failed.value).filter(([k]) => Number(k) !== n))
      return
    } catch (e) {
      if (gone) return
      if (attempt >= RETRIES) {
        asked.delete(n)
        failed.value = { ...failed.value, [n]: `не загрузилась (${errText(e)}), нажми, чтобы повторить` }
        return
      }
      await new Promise(r => setTimeout(r, 1000 * (attempt + 1)))
    }
  }
}
/** нажатие на страницу с ошибкой: пробуем снова (если страницы правда нет на сервере, нажатие ничего не даст) */
function retry(n: number) {
  failed.value = Object.fromEntries(Object.entries(failed.value).filter(([k]) => Number(k) !== n))
  asked.delete(n)
  load(n)
}
let gone = false

function watchFigures() {
  if (!io || !body.value) return
  for (const el of body.value.querySelectorAll<HTMLElement>('figure[data-n]')) io.observe(el)
}

function updateCurrent() {
  const root = body.value
  if (!root) return
  const top = root.scrollTop + 8
  let found: number | null = null
  for (const el of root.querySelectorAll<HTMLElement>('figure[data-n]')) {
    if (el.offsetTop + el.offsetHeight > top) {
      found = Number(el.dataset.n)
      break
    }
  }
  current.value = found
}
let raf = 0
const onScroll = () => {
  if (raf) return
  raf = requestAnimationFrame(() => {
    raf = 0
    updateCurrent()
  })
}

/** Перенос к странице книги (номер как в оглавлении); title попадает в заголовок панели. */
async function goTo(page: number, title = '') {
  emit('update:open', true)
  topic.value = title
  jumpNote.value = ''
  await nextTick()
  const el = body.value?.querySelector<HTMLElement>(`figure[data-n="${page}"]`)
  if (el && body.value) body.value.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' })
}
function jumpGo() {
  const n = Number(jump.value)
  if (!Number.isInteger(n) || n < 1) return
  if (!props.pages.includes(n)) {
    jumpNote.value = `страница ${n} ещё не загружена`
    return
  }
  void goTo(n, `Страница ${n}`)
}
defineExpose({ goTo })

watch(() => props.pages, async () => {
  await nextTick()
  watchFigures()
  updateCurrent()
})

const onKey = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && props.open) emit('update:open', false)
}
onMounted(() => {
  document.addEventListener('keydown', onKey)
  io = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) void load(Number((e.target as HTMLElement).dataset.n))
  }, { root: body.value, rootMargin: '900px 0px' })
  watchFigures()
  updateCurrent()
})
onBeforeUnmount(() => {
  gone = true
  queue.length = 0
  document.removeEventListener('keydown', onKey)
  splitUp()
  io?.disconnect()
  if (raf) cancelAnimationFrame(raf)
  for (const u of Object.values(urls.value)) URL.revokeObjectURL(u)
})

/* ---------- ручка ширины (как у карточки грамматики) ---------- */
/** движение и отпускание ловим на всём окне: ручка узкая, а палец или мышь быстро уходят с неё */
function splitDown(e: PointerEvent) {
  if (e.button !== 0) return
  e.preventDefault()
  emit('update:dragging', true)
  window.addEventListener('pointermove', splitMove)
  window.addEventListener('pointerup', splitUp)
  window.addEventListener('pointercancel', splitUp)
}
function splitMove(e: PointerEvent) {
  emit('update:split', Math.min(KGU_SPLIT.max, Math.max(KGU_SPLIT.min, (window.innerWidth - e.clientX) / window.innerWidth)))
}
function splitUp() {
  window.removeEventListener('pointermove', splitMove)
  window.removeEventListener('pointerup', splitUp)
  window.removeEventListener('pointercancel', splitUp)
  emit('update:dragging', false)
}
function splitReset() {
  emit('update:split', KGU_SPLIT.def)
  splitUp()
}
const gap = (i: number) => i > 0 && props.pages[i]! - props.pages[i - 1]! > 1
</script>

<template>
  <Teleport to="body">
    <Transition name="kr">
      <aside v-show="open" class="kr" :class="{ dragging }" role="complementary" aria-label="Учебник Korean Grammar in Use" :style="{ '--kgu-w': split * 100 + 'vw' }">
        <div class="gsplit" role="separator" aria-orientation="vertical" title="Потяни, чтобы изменить ширину. Двойной щелчок возвращает как было" @pointerdown="splitDown" @dblclick="splitReset"><i></i></div>
        <div class="col">
          <header>
            <div>
              <small>{{ current ? `страница ${current}` : 'учебник' }}</small>
              <b>{{ topic || 'Korean Grammar in Use' }}</b>
            </div>
            <form class="jump" @submit.prevent="jumpGo">
              <input v-model="jump" type="number" min="1" inputmode="numeric" placeholder="стр." aria-label="Номер страницы книги" @input="jumpNote = ''" />
              <button type="submit">Перейти</button>
            </form>
            <button type="button" class="x" aria-label="Закрыть" @click="emit('update:open', false)">✕</button>
          </header>
          <div v-if="jumpNote" class="note">{{ jumpNote }}</div>
          <div ref="body" class="body" @scroll.passive="onScroll">
            <template v-for="(n, i) in pages" :key="n">
              <div v-if="gap(i)" class="skip">страницы между {{ pages[i - 1] }} и {{ n }} ещё не загружены</div>
              <figure :data-n="n">
                <img v-if="urls[n]" :src="urls[n]" :alt="`Страница ${n} учебника`" />
                <div v-else-if="failed[n]" class="ph err" role="button" tabindex="0" @click="retry(n)" @keydown.enter="retry(n)">Страница {{ n }}: {{ failed[n] }}</div>
                <div v-else class="ph">Страница {{ n }}…</div>
                <figcaption>{{ n }}</figcaption>
              </figure>
            </template>
          </div>
        </div>
      </aside>
    </Transition>
  </Teleport>
</template>

<style scoped>
.kr { position: fixed; top: 0; right: 0; bottom: 0; z-index: 55; display: flex; width: var(--kgu-w); min-width: min(100vw, 320px); background: var(--surface, #fff); border-left: 1px solid var(--line); box-shadow: -12px 0 40px rgba(40, 30, 70, .22); }
.kr.dragging { user-select: none; }
.col { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.gsplit { flex: none; width: 14px; display: flex; align-items: center; justify-content: center; cursor: col-resize; touch-action: none; border-right: 1px solid var(--line); }
.gsplit i { width: 5px; height: 56px; border-radius: 3px; background: var(--line); transition: background .15s, height .15s; }
.gsplit:hover i, .dragging .gsplit i { background: var(--gold); height: 84px; }
header { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 14px 18px; border-bottom: 1px solid var(--line); }
header > div { display: flex; flex: 1; flex-direction: column; gap: 2px; min-width: 0; }
header small { font-size: 12px; font-weight: 700; letter-spacing: .04em; color: var(--gold); text-transform: uppercase; }
header b { font-size: 16px; line-height: 1.35; }
.jump { flex: none; display: flex; gap: 6px; }
.jump input { width: 64px; padding: 6px 8px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: inherit; font: inherit; font-size: 13px; }
.jump button { padding: 6px 12px; border: 1px solid var(--line); border-radius: 10px; background: var(--surface); color: inherit; font: inherit; font-size: 13px; font-weight: 600; cursor: pointer; }
.jump button:hover, .jump input:focus { border-color: var(--gold); outline: none; }
.note { padding: 6px 18px; font-size: 13px; color: #b3425f; background: rgba(179, 66, 95, .08); }
.x { flex: none; width: 34px; height: 34px; border: 1px solid var(--line); border-radius: 50%; background: var(--surface); color: inherit; font: inherit; cursor: pointer; }
.x:hover { border-color: var(--gold); }
.body { position: relative; flex: 1; min-height: 0; overflow-y: auto; padding: 16px; display: flex; flex-direction: column; gap: 18px; background: rgba(125, 100, 200, .06); }
figure { margin: 0; }
figure img { display: block; width: 100%; height: auto; aspect-ratio: 573 / 752; border-radius: 10px; box-shadow: 0 2px 14px rgba(40, 30, 70, .15); background: #fff; }
figcaption { margin-top: 6px; text-align: center; font-size: 12px; color: var(--muted); }
.ph { display: grid; place-items: center; aspect-ratio: 573 / 752; border-radius: 10px; border: 1px dashed var(--line); color: var(--muted); font-size: 14px; }
.ph.err { color: #b3425f; text-align: center; padding: 0 16px; cursor: pointer; }
.skip { text-align: center; font-size: 12.5px; color: var(--muted); padding: 2px 0; }
.kr-enter-active, .kr-leave-active { transition: transform .3s ease, opacity .3s ease; }
.kr-enter-from, .kr-leave-to { transform: translateX(40px); opacity: 0; }
@media (prefers-reduced-motion: reduce) { .kr-enter-active, .kr-leave-active { transition: none; } }
</style>
