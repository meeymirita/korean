<script setup lang="ts">
import { computed, ref, watch } from 'vue'

interface Scene { title: string; text: string; hint: string }
interface Book { scenes: Scene[]; ending: string[] }

const props = defineProps<{
  title: string
  series: string
  page: number
  pages: number
  fetchBook: () => Promise<unknown>
  koreanScene: (page: number) => { title?: string; text: string } | undefined
  missing?: boolean
  picture: (page: number) => string
  hasPicture?: (page: number) => boolean
  loaded?: number
  total?: number
}>()
const emit = defineEmits<{ reading: [active: boolean]; scene: [page: number]; retry: [] }>()
const dialog = ref<HTMLDialogElement>()
const spread = ref<HTMLElement>()
const book = ref<Book>()
const failed = ref(false)

function valid(data: unknown): data is Book {
  const b = data as Partial<Book> | null
  return Array.isArray(b?.scenes) && b.scenes.length === props.pages - 4
    && b.scenes.every(s => s && typeof s.title === 'string' && typeof s.text === 'string' && typeof s.hint === 'string')
    && Array.isArray(b.ending) && b.ending.length > 0 && b.ending.every(p => typeof p === 'string')
}

const index = ref(4)
const original = ref(false)
const expanded = ref(false)
const splitKey = 'manhwa_stories_reading_split'
const defaultSplit = 55
const minSplit = 35
const maxSplit = 78
const split = ref(defaultSplit)
const drag = ref<{ id: number; x: number; start: number; width: number }>()

function resize(value: number) {
  split.value = Math.max(minSplit, Math.min(maxSplit, Math.round(value)))
}

watch(split, value => {
  try {
    localStorage.setItem(splitKey, String(value))
  } catch {
    // Без доступа к хранилищу пропорции сохраняются только в открытой книге.
  }
})

function startResize(event: PointerEvent) {
  const panel = spread.value
  if (!panel || event.button !== 0 || !event.isPrimary) return
  const handle = event.currentTarget as HTMLElement
  const style = getComputedStyle(panel)
  const width = panel.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - handle.offsetWidth
  if (width <= 0) return
  handle.setPointerCapture(event.pointerId)
  drag.value = { id: event.pointerId, x: event.clientX, start: split.value, width }
}

function moveResize(event: PointerEvent) {
  const origin = drag.value
  if (!origin || event.pointerId !== origin.id) return
  resize(origin.start + 100 * (event.clientX - origin.x) / origin.width)
}

const sizeKey = 'manhwa_stories_font_size'
const defaultSize = 22
const minSize = 16
const maxSize = 40
const fontSize = ref(defaultSize)

function changeSize(size: number) {
  fontSize.value = size
  try {
    localStorage.setItem(sizeKey, String(size))
  } catch {
    // Без доступа к хранилищу настройка действует до закрытия книги.
  }
}
const zoom = ref<HTMLDialogElement>()
const last = computed(() => props.pages - 1)
const scene = computed(() => book.value?.scenes[index.value - 4])
const korean = computed(() => props.koreanScene(index.value))
const image = computed(() => props.picture(index.value))
const thumbnails = computed(() => {
  const count = Math.min(5, props.pages - 4)
  const start = Math.max(4, Math.min(index.value - 2, props.pages - count))
  return Array.from({ length: count }, (_, i) => ({ n: start + i, src: props.picture(start + i) }))
})

watch(index, () => {
  if (dialog.value?.open) emit('scene', index.value)
  if (spread.value) spread.value.scrollTop = 0
  closeDetails()
}, { flush: 'post' })

function go(n: number) {
  index.value = Math.max(4, Math.min(last.value, n))
}
function turn(event: KeyboardEvent) {
  if (zoom.value?.open || event.target instanceof HTMLInputElement) return
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault()
    dialog.value?.focus({ preventScroll: true })
    go(index.value + (event.key === 'ArrowLeft' ? -1 : 1))
  }
}
async function open() {
  try {
    const ratio = Number(localStorage.getItem(splitKey))
    if (Number.isInteger(ratio) && ratio >= minSplit && ratio <= maxSplit) split.value = ratio
    const saved = Number(localStorage.getItem(sizeKey))
    if (Number.isInteger(saved) && saved >= minSize && saved <= maxSize) fontSize.value = saved
  } catch {
    // В приватном режиме сохраняем текущий размер.
  }
  go(props.page)
  emit('scene', index.value)
  expanded.value = false
  if (!dialog.value?.open) {
    dialog.value?.showModal()
    emit('reading', true)
  }
  failed.value = false
  if (book.value) return
  try {
    const data = await props.fetchBook()
    if (!valid(data)) throw new Error()
    book.value = data
  } catch {
    failed.value = true
  }
}
function closeDetails() {
  dialog.value?.querySelectorAll('details').forEach(el => { el.open = false })
}
</script>

<template>
  <button class="read-ru" aria-haspopup="dialog" @click="open()">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg>
    Читать
  </button>
  <Teleport to="body">
    <dialog ref="dialog" class="translation" :class="{ expanded }" :style="{ '--story-size': fontSize + 'px' }" aria-labelledby="ru-title"
      @close="closeDetails(); emit('reading', false)" @click.self="dialog?.close()" @keydown="turn">
      <header>
        <div class="identity">
          <span class="logo"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg></span>
          <div><small>{{ series }}</small><h2 id="ru-title">{{ title }}</h2></div>
        </div>
        <nav v-if="scene" aria-label="Язык текста">
          <button :aria-pressed="!original" @click="original = false">Русский</button>
          <button lang="ko" :aria-pressed="original" :disabled="!korean" @click="original = true">한국어</button>
        </nav>
        <div class="tools">
          <button aria-label="Крупный текст" :aria-pressed="fontSize >= 28" @click="changeSize(fontSize >= 28 ? defaultSize : 28)">Aa</button>
          <button aria-label="Развернуть на весь экран" :aria-pressed="expanded" @click="expanded = !expanded">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path :d="expanded ? 'M9 4v5H4m11-5v5h5M4 15h5v5m6 0v-5h5' : 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5'"/></svg>
          </button>
          <button aria-label="Закрыть" autofocus @click="dialog?.close()">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18L18 6"/></svg>
          </button>
        </div>
      </header>
      <div v-if="failed" role="alert">Не удалось открыть русский текст. <button @click="open()">Повторить</button></div>
      <div v-else-if="!book || !scene" role="status">Загружаю историю…</div>
      <template v-else>
        <section ref="spread" :class="{ resizing: drag }" :style="{ '--photo': split + 'fr', '--text': (100 - split) + 'fr' }">
          <div class="gallery">
            <button v-if="image" class="art" aria-label="Увеличить иллюстрацию" @click="zoom?.showModal()">
              <img :src="image" :alt="scene.title">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6M7 10h6m-3-3v6"/></svg>
            </button>
            <div v-else class="placeholder">
              {{ hasPicture && !hasPicture(index) ? 'Сцена без иллюстрации' : missing ? 'Фото пока недоступно' : 'Загружаю фото…' }}
            </div>
            <small v-if="total && loaded !== total" class="download">Фото {{ loaded }} из {{ total }}</small>
            <button v-if="missing" @click="emit('retry')">Догрузить картинки</button>
            <div class="strip">
              <button v-for="item in thumbnails" :key="item.n" :aria-current="item.n === index ? 'page' : undefined"
                :aria-label="'Страница ' + item.n" @click="go(item.n)">
                <img v-if="item.src" :src="item.src" alt="">
                <b>{{ String(item.n).padStart(2, '0') }}</b>
              </button>
            </div>
          </div>
          <div
            role="separator" aria-label="Ширина иллюстрации" aria-orientation="vertical" tabindex="0"
            :aria-valuenow="split" :aria-valuemin="minSplit" :aria-valuemax="maxSplit" :aria-valuetext="split + '%'"
            title="Потяни, чтобы изменить ширину. Двойной щелчок вернёт исходный размер"
            @pointerdown="startResize" @pointermove="moveResize" @lostpointercapture="drag = undefined"
            @dblclick="resize(defaultSplit)"
            @keydown.left.stop.prevent="resize(split - 3)" @keydown.right.stop.prevent="resize(split + 3)"
            @keydown.home.prevent="resize(minSplit)" @keydown.end.prevent="resize(maxSplit)"
          />
          <article>
            <div class="tag" aria-live="polite">Страница {{ String(index).padStart(2, '0') }}</div>
            <h3 :lang="original ? 'ko' : 'ru'">{{ original ? korean?.title || scene.title : scene.title }}</h3>
            <p :key="String(original)" :lang="original ? 'ko' : 'ru'">{{ original && korean ? korean.text : scene.text }}</p>
            <details class="words">
              <summary>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14"/></svg>
                Слова и выражения
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>
              </summary>
              <ul><li v-for="(word, j) in scene.hint.split(' · ')" :key="j">{{ word }}</li></ul>
            </details>
            <details v-if="index === last" class="ending">
              <summary>Открыть развязку на русском</summary>
              <p v-for="(line, i) in book.ending" :key="i">{{ line }}</p>
            </details>
          </article>
        </section>
        <footer>
          <button :disabled="index === 4" @click="go(index - 1)">
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12H4m7-7-7 7 7 7"/></svg>Назад
          </button>
          <label class="page-control">
            <input type="range" min="4" :max="last" :value="index" aria-label="Страница истории"
              @input="go(($event.target as HTMLInputElement).valueAsNumber)">
            <span>{{ index }} / {{ pages }}</span>
          </label>
          <label class="size-control">
            <span>Текст</span>
            <input type="range" :min="minSize" :max="maxSize" :value="fontSize" aria-label="Размер текста"
              :aria-valuetext="fontSize + ' px'" @input="changeSize(($event.target as HTMLInputElement).valueAsNumber)">
            <span>{{ fontSize }} px</span>
          </label>
          <button class="next" @click="index < last ? go(index + 1) : dialog?.close()">
            <template v-if="index < last">Дальше<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg></template>
            <template v-else>К книге</template>
          </button>
        </footer>
      </template>
    </dialog>
    <dialog v-if="scene" ref="zoom" class="zoom" aria-label="Иллюстрация" @click="zoom?.close()">
      <button aria-label="Закрыть иллюстрацию"><img v-if="image" :src="image" :alt="scene?.title"></button>
    </dialog>
  </Teleport>
</template>

<style scoped>
button, summary { cursor: pointer; font: inherit; }
button, header, footer, nav, summary, .identity, .tools { display: flex; align-items: center; gap: 10px; }
button { color: inherit; font: 600 15px/1.45 system-ui; border: 0; background: transparent; padding: 0; justify-content: center; }
button:disabled { opacity: .46; cursor: default; }
button:hover:not(:disabled) { filter: brightness(.9); }
svg { flex: none; width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }
.read-ru { display: inline-flex; gap: 7px; color: white; background: #23635c; vertical-align: middle; padding: 8px 13px; border-radius: 14px; }
.read-ru svg { width: 18px; height: 18px; }
dialog { border: 0; padding: 0; margin: auto; max-width: none; max-height: none; }
dialog::backdrop { background: rgb(9 29 49 / 80%); backdrop-filter: blur(16px); }
.translation {
  --pad: clamp(18px, 2.5vw, 36px);
  width: min(93vw, 1320px); max-height: 94dvh; overflow: hidden;
  color: #142f40; background: #fffcf6; border-radius: 26px; box-shadow: 0 30px 80px #06182666;
  font: 16px/1.5 system-ui; color-scheme: light;
}
.translation[open] { display: flex; flex-direction: column; }
.translation.expanded { width: 100%; height: 100dvh; max-height: 100dvh; border-radius: 0; }
header, footer { flex: none; padding: clamp(12px, 2.5vh, 23px) var(--pad); gap: 20px; }
header { border-bottom: 1px solid #e8e4da; }
.identity { margin-right: auto; gap: 16px; }
.logo { display: grid; place-items: center; background: #e2eeea; color: #166967; border-radius: 16px; width: 51px; height: 51px; flex: none; }
.logo svg { width: 28px; height: 28px; }
small, .tag { font: bold 12px system-ui; letter-spacing: 2px; color: #29736f; text-transform: uppercase; }
h2, h3 { font-family: Georgia, 'Noto Serif', serif; color: inherit; margin: 0; line-height: 1.25; }
h2 { font-size: 23px; }
nav { background: #f0ede6; border-radius: 30px; padding: 4px; gap: 0; }
nav button { padding: 10px 24px; border-radius: 30px; white-space: nowrap; }
nav [aria-pressed=true], .next { background: #12645f; color: white; }
.tools { border-left: 1px solid #ddd9d2; padding-left: 16px; }
.tools button { font: 22px Georgia, serif; width: 42px; height: 42px; border-radius: 50%; }
.tools button:last-child { background: #f2efe9; }
.tools [aria-pressed=true] { background: #d9eae5; }
.translation > div { padding: var(--pad); }
section { flex: 1 1 auto; overflow: auto; overscroll-behavior: contain; display: grid; grid-template-columns: minmax(0, var(--photo)) 32px minmax(0, var(--text)); padding: var(--pad); }
[role=separator] { cursor: col-resize; touch-action: none; }
[role=separator]::before { content: ''; display: block; position: sticky; top: 24dvh; width: 5px; height: 74px; margin: 0 auto; border-radius: 6px; background: #91aaa6; }
[role=separator]:is(:hover, :focus-visible)::before, .resizing [role=separator]::before { background: #12645f; }
.resizing { user-select: none; }
.download { display: block; margin-top: 8px; color: #355657; }
.gallery { min-width: 0; align-self: start; }
.art, .placeholder { position: relative; width: 100%; border-radius: 17px; overflow: hidden; background: #e2eeea; }
.placeholder { display: grid; place-items: center; aspect-ratio: 2; }
img { display: block; width: 100%; }
.art { cursor: zoom-in; }
.art img { height: auto; max-height: 60dvh; object-fit: contain; }
.art svg { position: absolute; bottom: 14px; right: 14px; color: white; background: #0d2937aa; padding: 11px; border-radius: 50%; box-sizing: content-box; }
.strip { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 12px; margin: 18px 4px 4px; }
.strip button { position: relative; aspect-ratio: 1.7; background: #e2eeea; border-radius: 9px; }
.strip img { height: 100%; position: absolute; object-fit: cover; border-radius: inherit; filter: brightness(.76); }
.strip [aria-current] { outline: 3px solid #12776f; outline-offset: 3px; }
.strip [aria-current] img { filter: none; }
.strip b { position: absolute; left: 6px; bottom: 5px; color: white; background: #132b3fbd; font: 600 12px system-ui; padding: 2px 6px; border-radius: 5px; }
article { display: flex; flex-direction: column; padding: 6px 6px 0 0; overflow-wrap: anywhere; }
.tag { display: flex; align-items: center; gap: 13px; color: #af503d; }
.tag::before { content: ''; height: 2px; width: 33px; background: #d67c62; }
h3 { font-size: clamp(26px, 2.6vw, 37px); letter-spacing: -.025em; margin: 12px 0 16px; }
p { font: var(--story-size)/1.58 Georgia, 'Liberation Serif', serif; color: #223343; white-space: pre-line; margin: 0 0 22px; }
[lang=ko]:is(p,h3) { font-family: 'Noto Serif CJK KR', serif; word-break: keep-all; }
p[lang=ko] { line-height: 1.75; }
.words ul { font-size: max(16px, calc(var(--story-size) * .85)); }
details { border-radius: 13px; background: #edf3ee; color: #165854; padding: 16px 18px; font-size: 15px; }
.words { margin-top: auto; }
summary { font-weight: 600; }
summary svg:last-child { margin-left: auto; }
details[open] svg:last-child { transform: rotate(180deg); }
.ending { margin-top: 12px; background: #f6e8df; }
.ending p { margin: 14px 0 0; }
footer { border-top: 1px solid #e8e4da; font-size: 15px; }
footer button { padding: 12px 20px; border: 1px solid #dcdad1; border-radius: 28px; }
.next { margin-left: auto; border-color: transparent; }
footer label { display: flex; align-items: center; gap: 12px; min-width: 0; white-space: nowrap; font-variant-numeric: tabular-nums; }
.page-control { flex: 1.2; margin-left: auto; }
.size-control { flex: 1; padding-left: 20px; border-left: 1px solid #ddd9d2; color: #155d57; font-weight: 600; }
.size-control span:last-child { min-width: 3em; }
footer input { flex: 1; min-width: 0; height: 32px; margin: 0; accent-color: #12645f; cursor: pointer; }
.zoom { background: transparent; }
.zoom button { cursor: zoom-out; }
.zoom img { width: auto; max-width: 98vw; max-height: 96dvh; object-fit: contain; }
@media (max-width: 900px) {
  header { flex-wrap: wrap; gap: 10px; }
  .identity { flex: 1; }
  nav { order: 3; width: 100%; }
  nav button { flex: 1; padding: 6px; }
  .tools { padding: 0; gap: 2px; border: none; }
  .tools button { width: 36px; height: 36px; }
  .logo { display: none; }
  h2 { font-size: 18px; }
  small { font-size: 10px; letter-spacing: 1px; }
  .translation { width: 97vw; max-height: 97dvh; border-radius: 18px; }
  section { display: block; }
  [role=separator] { display: none; }
  article { padding: 24px 0 0; }
  .strip { gap: 9px; }
  .strip b { left: 2px; bottom: 2px; padding: 0 3px; font-size: 10px; }
  header, footer { padding-block: 10px; }
  footer { gap: 6px; font-size: 13px; justify-content: space-between; }
  footer button { padding: 9px; gap: 3px; font-size: 13px; }
  footer svg { width: 16px; }
  footer { flex-wrap: wrap; }
  .page-control { margin: 0 6px; gap: 8px; }
  .size-control { order: -1; flex: 0 0 100%; padding: 0; border: 0; font-size: 15px; }
  .next { margin-left: 0; }
}
@media (max-width: 440px) {
  footer button svg { display: none; }
  .page-control input { width: 0; }
}
@media (max-height: 500px) {
  header, footer { padding-block: 4px; }
  nav { order: 0; width: auto; }
  .identity, footer svg { display: none; }
  .tools { margin-left: auto; }
  nav button { padding: 5px; font-size: 13px; }
}
</style>
