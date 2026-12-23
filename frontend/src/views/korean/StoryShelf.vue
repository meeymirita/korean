<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { fetchT, LONG_TIMEOUT } from '@/lib/http'
import { useProgressStore } from '@/stores/progress'

interface Story {
  slug: string
  title: string
  ko: string
  number: string
  series: string
  cover: string
  description: string
  pages: number
  questions: string[]
}

const route = useRoute()
const progress = useProgressStore()
const catalog = ref<Story[]>()
const current = computed(() => catalog.value?.find(item => item.slug === route.query.story))
const source = ref('')
const error = ref(false)
const storageError = ref(false)
const split = ref(62)
const reader = ref<HTMLElement>()
const dragging = ref(false)
const frame = ref<HTMLIFrameElement>()
const page = ref(1)
const prefix = 'manhwa_stories_'
const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`

async function load(id: string) {
  const res = await fetchT('/api/manhwa/_stories/' + encodeURIComponent(id), {
    headers: { Authorization: 'Bearer ' + progress.bearer },
  }, LONG_TIMEOUT)
  if (!res.ok) throw new Error(String(res.status))
  return await res.json() as { stories?: Story[]; html?: string }
}

async function getCatalog() {
  error.value = false
  try {
    const data = await load('catalog')
    if (!Array.isArray(data.stories)) throw new Error()
    catalog.value = data.stories
  } catch {
    error.value = true
  }
}

async function openStory(story?: Story) {
  source.value = ''
  error.value = false
  page.value = 1
  if (!story) return
  try {
    const data = await load(story.slug)
    if (!data.html) throw new Error()
    if (current.value === story) source.value = '<!doctype html>' + policy + data.html.replace(/^<!doctype html>/i, '')
  } catch {
    if (current.value === story) error.value = true
  }
}

function remember(key: string, value: string) {
  try {
    localStorage.setItem(prefix + key, value)
  } catch {
    storageError.value = true
  }
}
function recall(key: string) {
  try {
    return localStorage.getItem(prefix + key)
  } catch {
    storageError.value = true
    return null
  }
}
function resize(value: number) {
  split.value = Math.max(35, Math.min(78, Math.round(value)))
}
function move(event: PointerEvent) {
  if (!dragging.value || !reader.value) return
  const rect = reader.value.getBoundingClientRect()
  resize(100 * (event.clientX - rect.left) / rect.width)
}
function start(event: PointerEvent) {
  if (event.button !== 0 || !event.isPrimary) return
  const handle = event.currentTarget as HTMLElement
  handle.setPointerCapture(event.pointerId)
  dragging.value = true
}

function jump(n: number) {
  const doc = frame.value?.contentDocument
  const target = doc?.getElementById('p' + n)
  if (target && doc) doc.documentElement.scrollTop = target.offsetTop
}

// Документ с Диска не исполняет скрипты. Только родитель сохраняет ответы и листает страницы.
function ready() {
  const doc = frame.value?.contentDocument
  const story = current.value
  if (!doc || !story || !doc.querySelector('#p1')) return
  const key = story.slug + '_'
  for (const field of doc.querySelectorAll<HTMLTextAreaElement>('textarea[id]')) {
    if (!/^q\d+$/.test(field.id)) continue
    field.value = recall(key + field.id) ?? ''
    field.addEventListener('input', () => remember(key + field.id, field.value))
  }
  for (const link of doc.links) {
    link.addEventListener('click', event => {
      event.preventDefault()
      if (/^#p\d+$/.test(link.hash)) jump(Number(link.hash.slice(2)))
    })
  }
  const pages = Array.from(doc.querySelectorAll('section'))
  doc.addEventListener('scroll', () => {
    const index = pages.findIndex(el => el.getBoundingClientRect().bottom > doc.documentElement.clientHeight / 3)
    if (index >= 0 && index + 1 !== page.value) {
      page.value = index + 1
      remember(key + 'page', String(page.value))
    }
  })
  jump(Number(recall(key + 'page')) || 1)
}

watch(current, openStory)
watch(split, async value => {
  remember('split', String(value))
  // При смене ширины страницы меняют высоту. Сохраняем место внутри текущей.
  const doc = frame.value?.contentDocument
  const el = doc?.getElementById('p' + page.value)
  if (!doc || !el || !el.offsetHeight) return
  const fraction = (doc.documentElement.scrollTop - el.offsetTop) / el.offsetHeight
  await nextTick()
  doc.documentElement.scrollTop = el.offsetTop + el.offsetHeight * fraction
})
onMounted(() => {
  resize(Number(recall('split')) || 62)
  void getCatalog()
})
</script>

<template>
  <div v-if="current" class="toolbar">
    <RouterLink :to="{ query: { tab: 'stories' } }">← К историям</RouterLink>
    <template v-if="source">
      <button :disabled="page <= 1" aria-label="Предыдущая страница" @click="jump(page - 1)">←</button>
      <span>{{ page }} / {{ current.pages }}</span>
      <button :disabled="page >= current.pages" aria-label="Следующая страница" @click="jump(page + 1)">→</button>
    </template>
  </div>
  <p v-if="error" role="alert">
    Не удалось загрузить {{ current ? 'историю' : 'список историй' }}.
    <button @click="current ? openStory(current) : getCatalog()">Повторить</button>
  </p>
  <p v-else-if="!catalog || (current && !source)" role="status">Загружаю…</p>
  <div v-else-if="current" ref="reader" class="reader" :class="{ dragging }" :style="{ '--split': split + '%' }">
    <iframe ref="frame" :title="current.title" sandbox="allow-same-origin" :srcdoc="source" @load="ready" />
    <div
      role="separator" aria-label="Ширина истории" aria-orientation="vertical" tabindex="0"
      :aria-valuenow="split" :aria-valuemin="35" :aria-valuemax="78"
      title="Потяни, чтобы изменить ширину. Двойной щелчок вернёт исходный размер"
      @pointerdown="start" @pointermove="move" @lostpointercapture="dragging = false"
      @dblclick="resize(62)" @keydown.left.prevent="resize(split - 3)" @keydown.right.prevent="resize(split + 3)"
      @keydown.home.prevent="resize(35)" @keydown.end.prevent="resize(78)"
    />
    <aside>
      <small>{{ current.series }} · Дело {{ current.number }}</small>
      <h2>{{ current.title }}</h2>
      <p>{{ current.description }}</p>
      <h3>Что выяснить</h3>
      <ol><li v-for="question in current.questions" :key="question">{{ question }}</li></ol>
      <p class="hint">{{ storageError ? 'Браузер не сохраняет записи.' : 'Ответы и страница сохраняются в этом браузере.' }}</p>
      <button @click="jump(3)">К уликам</button>
      <button @click="jump(current.pages)">Моя версия</button>
    </aside>
  </div>
  <div v-else class="cards">
    <p v-if="!catalog.length">Здесь появятся учебные истории.</p>
    <RouterLink v-for="item in catalog" :key="item.slug" class="story" :to="{ query: { tab: 'stories', story: item.slug } }">
      <img :src="item.cover" alt="" />
      <div>
        <small>{{ item.series }} · Дело {{ item.number }}</small>
        <h2>{{ item.title }}</h2>
        <span>{{ item.ko }} · {{ item.pages }} стр.</span>
        <p>{{ item.description }}</p>
        <strong>Открыть дело →</strong>
      </div>
    </RouterLink>
  </div>
</template>

<style scoped>
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(345px, 100%), 1fr)); gap: 18px; }
.story, aside { background: var(--surface); border: 1px solid var(--line); border-radius: 20px; overflow: hidden; color: inherit; line-height: 1.55; }
.story { text-decoration: none; transition: transform .18s; }
.story:hover { transform: translateY(-2px); border-color: var(--gold); }
.story img { width: 100%; aspect-ratio: 1.6; display: block; object-fit: cover; object-position: center 26%; }
.story div, aside { padding: clamp(14px, 2vw, 26px); }
small, .story span, .hint { color: var(--muted); font-size: 13px; }
h2 { font-size: 23px; margin: 6px 0; line-height: 1.2; }
p, li { margin: 10px 0; }
ol { padding-left: 22px; }
.toolbar { display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.toolbar a { margin-right: auto; color: inherit; }
button { padding: 7px 12px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); font: inherit; cursor: pointer; color: inherit; }
button:hover { border-color: var(--gold); }
button:disabled { opacity: .4; }
aside button { margin: 4px; }
.reader { display: grid; grid-template-columns: minmax(0, var(--split)) 24px minmax(0, 1fr); height: 75dvh; }
iframe { width: 100%; height: 100%; border: 0; border-radius: 16px; background: var(--line); }
aside { overflow: auto; overflow-wrap: anywhere; }
[role=separator] { display: grid; place-items: center; cursor: col-resize; touch-action: none; }
[role=separator]::before { content: ''; width: 5px; height: 74px; border-radius: 6px; background: var(--muted); }
[role=separator]:hover::before, .dragging [role=separator]::before { background: var(--gold); }
.dragging { user-select: none; }
.dragging iframe { pointer-events: none; }
@media (max-width: 760px) {
  .reader { display: flex; flex-direction: column; height: auto; gap: 12px; }
  [role=separator] { display: none; }
  iframe { height: 72dvh; }
}
</style>
