<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { fetchBytes, TIMEOUT } from '@/lib/http'
import { askConfirm } from '@/composables/useConfirm'
import { useToastStore } from '@/stores/toast'
import { useProgressStore } from '@/stores/progress'
import StoryRussian from './StoryRussian.vue'
import StoryCheck from './StoryCheck.vue'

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
const toast = useToastStore()
const catalog = ref<Story[]>()
const selectedSeries = ref('')
const filters = computed(() => {
  const counts = new Map<string, number>()
  for (const { series } of catalog.value ?? []) {
    if (series) counts.set(series, (counts.get(series) ?? 0) + 1)
  }
  return [
    { series: '', label: 'Все', count: catalog.value?.length ?? 0 },
    ...Array.from(counts, ([series, count]) => ({
      series, count,
      label: series === 'Тайны Сеула' ? 'Детективы' : series === 'Любовь в Сеуле' ? 'Романтика и драма' : series,
    })),
  ]
})
const visibleStories = computed(() => selectedSeries.value
  ? catalog.value?.filter(item => item.series === selectedSeries.value)
  : catalog.value)

function selectSeries(series: string) {
  selectedSeries.value = series
  remember('series', series)
}

const reading = computed(() => route.path === '/korean/story')
const current = computed(() => reading.value ? catalog.value?.find(item => item.slug === route.query.id) : undefined)
const source = ref('')
const notes = ref('')
const error = ref(false)
const storageError = ref(false)
const split = ref(62)
const reader = ref<HTMLElement>()
const dragging = ref(false)
const frame = ref<HTMLIFrameElement>()
const imagesReady = ref(false)
let translationOpen = false
const loaded = ref(0)
const total = ref(0)
const stage = ref('Открываю историю')
const missing = ref(false)
let generation = 0
let fastHtml = ''
const translatedPage = ref<number>()
const photos = ref<HTMLImageElement[]>([])
const photoIndex = ref(-1)
const photo = computed(() => photos.value[photoIndex.value])
const focus = computed(() => Number(photo.value?.closest('section')?.id.slice(1)) || translatedPage.value || page.value)
const files = new Map<string, string>()
const active = new Set<string>()
const failures = new Set<string>()
const retried = new Set<string>()
const waiting = new Set<string>()
const imagePattern = /^[a-f0-9]{64}\.(webp|jpg|png)$/
const root = '/api/manhwa/_stories/'
const headers = () => ({ Authorization: 'Bearer ' + progress.bearer })

const preview = ref<HTMLDialogElement>()
const pictureRevision = ref(0)
const illustration = computed(() => {
  void pictureRevision.value
  return safePicture(photo.value?.src)
})
const fullSize = ref(false)

function release() {
  preview.value?.close()
  translationRequest = undefined
  photos.value = []
  photoIndex.value = -1
  generation++
  for (const url of files.values()) URL.revokeObjectURL(url)
  files.clear()
  active.clear()
  failures.clear()
  retried.clear()
  waiting.clear()
  translatedPage.value = undefined
}

async function imageUrl(file: string) {
  if (!imagePattern.test(file)) throw new Error()
  const { status, bytes } = await fetchBytes(root + 'reader/images/' + file, { headers: headers() }, TIMEOUT)
  if (status !== 200 || !bytes.byteLength) throw new Error()
  const type = file.endsWith('.jpg') ? 'jpeg' : file.split('.').pop()
  const url = URL.createObjectURL(new Blob([bytes], { type: 'image/' + type }))
  const check = new Image()
  check.src = url
  try {
    await check.decode()
    return url
  } catch (e) {
    URL.revokeObjectURL(url)
    throw e
  }
}

let covers: IntersectionObserver | undefined
const vCover = {
  mounted(el: HTMLImageElement, { value }: { value: string }) {
    if (!imagePattern.test(value)) {
      if (value?.startsWith('data:image/')) el.src = value
      return
    }
    el.dataset.file = value
    covers ??= new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        const img = entry.target as HTMLImageElement
        covers?.unobserve(img)
        void imageUrl(img.dataset.file!).then(url => {
          if (img.isConnected) img.src = url
          else URL.revokeObjectURL(url)
        }).catch(() => { img.alt = 'Обложка недоступна' })
      }
    }, { rootMargin: '250px' })
    covers.observe(el)
  },
  unmounted(el: HTMLImageElement) {
    covers?.unobserve(el)
    if (el.src.startsWith('blob:')) URL.revokeObjectURL(el.src)
  },
}

// Из изолированной книги берём только видимый текст сцены, без заданий и записей.
function koreanScene(n: number) {
  if (!imagesReady.value) return
  const section = frame.value?.contentDocument?.getElementById('p' + n)
  if (!section) return
  const title = section.querySelector<HTMLElement>('.row > b')?.innerText.trim()
  const blocks = section.querySelectorAll<HTMLElement>(':scope > :is(.panel, .night, .paper, .chat, .grid, table)')
  const text = Array.from(blocks, block => {
    if (block.matches('.chat')) {
      return Array.from(block.querySelectorAll('p'), line => line.innerText.trim().replace(/\n+/, '　')).join('\n')
    }
    return block.innerText.trim().replace(/\n{2,}/g, '\n').replace(/([.?!])“/g, '$1 “')
  }).filter(Boolean).join('\n\n')
  return text ? { title, text } : undefined
}

function hasPicture(n: number) {
  return imagesReady.value && !!frame.value?.contentDocument?.querySelector('#p' + n + ' img')
}

function picture(n: number) {
  if (!imagesReady.value) return ''
  // Изменение src внутри iframe не отслеживается Vue.
  void pictureRevision.value
  const src = frame.value?.contentDocument?.querySelector<HTMLImageElement>('#p' + n + ' img')?.src
  return safePicture(src)
}

function safePicture(src?: string) {
  return src && (src.startsWith('blob:') || /^data:image\/(jpeg|webp|png);base64,/.test(src)) ? src : ''
}

function showPhoto(index: number) {
  if (!photos.value[index]) return
  fullSize.value = false
  photoIndex.value = index
  preview.value?.showModal()
}

function album() {
  const index = photos.value.findIndex(img => Number(img.closest('section')?.id.slice(1)) >= page.value)
  showPhoto(index < 0 ? 0 : index)
}

function bindPicture(img: HTMLImageElement, index: number) {
  if (img.closest('a, button')) return
  img.tabIndex = 0
  img.setAttribute('role', 'button')
  img.setAttribute('aria-haspopup', 'dialog')
  img.setAttribute('aria-label', 'Увеличить иллюстрацию ' + img.alt)
  const show = () => showPhoto(index)
  img.addEventListener('click', show)
  img.addEventListener('keydown', event => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    show()
  })
}
const help = ref<HTMLDialogElement>()
const page = ref(1)
const prefix = 'manhwa_stories_'
const policy = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">`

interface Payload { stories?: Story[]; story?: Story; html?: string; pictures?: string[] }

async function load(id: string, label?: string, compact = false): Promise<Payload> {
  const request = generation
  if (label) {
    stage.value = label
    loaded.value = total.value = 0
  }
  const url = root + (compact ? 'reader/' : '') + encodeURIComponent(id)
  const { status, bytes } = await fetchBytes(url, { headers: headers() }, TIMEOUT, (got, size) => {
    if (label && request === generation) {
      loaded.value = got
      total.value = size
    }
  })
  if (request !== generation) throw new Error()
  if (status === 404 && compact) return load(id, label)
  if (status === 404 && id.endsWith('-fast')) return {}
  if (status !== 200) throw new Error(String(status))
  return JSON.parse(new TextDecoder().decode(bytes)) as Payload
}

// Кнопка «Читать» использует уже начатый запрос. После ошибки разрешаем повтор.
let translationRequest: Promise<Payload> | undefined
function fetchTranslation() {
  const request = generation
  translationRequest ??= load(current.value!.slug + '-ru').catch((err: unknown) => {
    if (generation === request) translationRequest = undefined
    throw err
  })
  return translationRequest
}

async function getCatalog() {
  translationOpen = false
  release()
  const request = generation
  error.value = missing.value = imagesReady.value = false
  source.value = fastHtml = ''
  catalog.value = undefined
  page.value = 1
  const slug = route.query.id
  try {
    if (reading.value && typeof slug === 'string' && /^[a-z0-9-]{1,31}$/.test(slug)) {
      const first = await load(slug + '-fast', 'Открываю текст', true)
      if (request !== generation) return
      if (first?.story?.slug === slug && first.html) {
        fastHtml = first.html
        catalog.value = [first.story]
        return
      }
    }
    const data = await load('catalog', 'Открываю каталог', true)
    if (request !== generation) return
    if (!Array.isArray(data.stories)) throw new Error()
    catalog.value = data.stories
    if (!reading.value) {
      const saved = recall('series')
      selectedSeries.value = filters.value.find(item => item.series === saved)?.series ?? ''
    }
  } catch {
    if (request === generation) error.value = true
  }
}

async function openStory(story?: Story) {
  if (!story) return
  notes.value = recall(story.slug + '_notes') ?? ''
  try {
    const html = fastHtml || (await load(story.slug, 'Открываю книгу')).html
    if (!html) throw new Error()
    if (current.value === story) {
      loaded.value = total.value = 0
      void fetchTranslation().catch(() => undefined)
      source.value = '<!doctype html>' + policy + html.replace(/^<!doctype html>/i, '')
    }
  } catch {
    if (current.value === story) error.value = true
  }
}

// У старых книг один запрос даёт до четырёх кадров.
function illustrations(retry = false) {
  const doc = frame.value?.contentDocument
  const story = current.value
  if (!doc || !story || !imagesReady.value) return
  const request = generation
  // При смене страницы сначала обслуживаем открытый кадр. Остальные файлы
  // продолжают загружаться в фоне даже без прокрутки.
  const key = (img: HTMLImageElement) => img.dataset.file || 'part-' + img.dataset.part
  const pageOf = (img: HTMLImageElement) => Number(img.closest('section')?.id.slice(1))
  const priority = (img: HTMLImageElement) => {
    const n = pageOf(img)
    if (n === focus.value) return 0
    if (n === 1 || (focus.value < 4 && n === 4)) return 1
    return 2 + Math.abs(n - focus.value)
  }
  if (retry) failures.clear()
  const pending = photos.value.filter(img => !img.hasAttribute('src') && (img.dataset.file || img.dataset.part))
    .sort((a, b) => priority(a) - priority(b))
  total.value = photos.value.length
  loaded.value = total.value - pending.length
  missing.value = pending.some(img => failures.has(key(img)))
  for (const img of pending) {
    // Пятое место оставляем для перехода к ещё не загруженной сцене.
    if (active.size >= (priority(img) === 0 ? 5 : 4)) break
    const id = key(img)
    if (active.has(id) || failures.has(id) || waiting.has(id)) continue
    active.add(id)
    void fill(img).catch(() => {
      if (request !== generation) return
      if (retried.has(id)) {
        failures.add(id)
        return
      }
      retried.add(id)
      waiting.add(id)
      setTimeout(() => {
        if (request !== generation) return
        waiting.delete(id)
        illustrations()
      }, 1500)
    }).finally(() => {
      if (request !== generation) return
      active.delete(id)
      illustrations()
    })
  }

  async function fill(img: HTMLImageElement) {
    const { file, part } = img.dataset
    if (file) {
      const url = files.get(file) ?? await imageUrl(file)
      if (request !== generation) return URL.revokeObjectURL(url)
      files.set(file, url)
      for (const el of Array.from(doc!.images)) if (el.dataset.file === file) el.src = url
    } else {
      if (!part || !/^\d+$/.test(part)) throw new Error()
      const { pictures } = await load(story!.slug + '-img-' + part)
      if (request !== generation) return
      for (const el of Array.from(doc!.images)) {
        if (el.dataset.part !== part) continue
        const src = pictures?.[Number(el.dataset.index)]
        if (typeof src !== 'string' || !src.startsWith('data:image/webp;base64,')) throw new Error()
        el.src = src
      }
    }
    pictureRevision.value++
  }
}

watch(focus, () => illustrations())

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
async function clearWriting() {
  const story = current.value
  const doc = frame.value?.contentDocument
  if (!story || !doc) return
  const confirmed = await askConfirm({
    title: 'Очистить ответы и заметки?',
    text: `Все записи в деле «${story.title}» исчезнут из этого браузера. Восстановить их не получится.`,
    ok: 'Очистить',
    danger: true,
  })
  if (!confirmed || current.value !== story || frame.value?.contentDocument !== doc) return

  const key = prefix + story.slug + '_'
  try {
    for (const name of Object.keys(localStorage)) {
      if (name.startsWith(key) && /^(notes|q\d+)$/.test(name.slice(key.length))) localStorage.removeItem(name)
    }
  } catch {
    return toast.error('Не удалось очистить записи в браузере')
  }
  notes.value = ''
  for (const field of doc.querySelectorAll('textarea')) field.value = ''
  toast.ok('Ответы и заметки очищены')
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

// Перевод листается отдельно. При повороте экрана высота страниц под окном меняется.
function translation(active: boolean) {
  translationOpen = active
  if (!active) {
    translatedPage.value = undefined
    const doc = frame.value?.contentDocument
    const bounds = doc?.getElementById('p' + page.value)?.getBoundingClientRect()
    if (!doc || !bounds) return
    const marker = doc.documentElement.clientHeight / 3
    if (bounds.top > marker || bounds.bottom <= marker) jump(page.value)
  }
}

function updateAnswer(id: string, value: string) {
  const field = frame.value?.contentDocument?.getElementById(id)
  if (field?.tagName !== 'TEXTAREA' || !/^q\d+$/.test(id)) return
  const area = field as HTMLTextAreaElement
  area.value = value
  area.dispatchEvent(new Event('input', { bubbles: true }))
}

function fields() {
  const doc = frame.value?.contentDocument
  return Array.from(doc?.querySelectorAll<HTMLTextAreaElement>('section textarea[id]') ?? [], el => ({
    page: Number(el.closest('section')?.id.slice(1)),
    id: el.id,
    question: el.closest('label')?.innerText.trim().replace(/^(\d{2})(?=\D)/, '$1 · ') || el.getAttribute('aria-label') || el.id,
    answer: el.value,
  }))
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
  imagesReady.value = true
  // Встроенное дело заполняет панель без серых полей печатного макета.
  const style = doc.createElement('style')
  style.media = 'screen'
  style.textContent = `
    body { background: white; }
    img:is([data-part],[data-file]):not([src]) { background: #e6eeed; color: #355657; }
    main img[width][height], main .below img { max-width: 100%; height: auto; object-fit: contain; }
    main img[role="button"][src] { cursor: zoom-in; }
    main img[role="button"]:focus-visible { outline: 3px solid #227876; outline-offset: 3px; }
    @media (min-width: 691px) {
      main .below { grid-template-columns: min(39%, 512px) minmax(0, 1fr); }
    }
    main { max-width: none; }
    main > section { margin: 0; box-shadow: none; }
    main > section + section { border-top: 1px solid #dfe6eb; }
  `
  doc.head.append(style)
  photos.value = Array.from(doc.querySelectorAll<HTMLImageElement>('section img'))
  photos.value.forEach((img, i) => {
    if (img.dataset.file || img.dataset.part) {
      img.loading = 'lazy'
      img.decoding = 'async'
    }
    bindPicture(img, i)
  })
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
    if (translationOpen) return
    const index = pages.findIndex(el => el.getBoundingClientRect().bottom > doc.documentElement.clientHeight / 3)
    if (index >= 0 && index + 1 !== page.value) {
      page.value = index + 1
      remember(key + 'page', String(page.value))
    }
  })
  page.value = Number(recall(key + 'page')) || 1
  jump(page.value)
  illustrations()
}

watch(current, openStory)
watch(() => route.query.id, () => { if (reading.value) void getCatalog() })
onBeforeUnmount(() => { release(); covers?.disconnect() })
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
  <div v-if="reading" class="toolbar">
    <RouterLink to="/korean/manhwa?tab=stories">← К историям</RouterLink>
    <h1 v-if="current">{{ current.title }}</h1>
    <template v-if="source && current">
      <nav class="actions" aria-label="Чтение">
        <button @click="jump(3)">Сцены</button>
        <StoryRussian
          :key="current.slug" :title="current.title" :series="current.series" :page="page" :pages="current.pages"
          :fetch-book="fetchTranslation" :picture="picture" :korean-scene="koreanScene"
          :has-picture="hasPicture" :loaded="loaded" :total="total"
          @reading="translation" @scene="translatedPage = $event" :missing="missing" @retry="illustrations(true)"
        />
        <button :disabled="!photos.length" aria-haspopup="dialog" @click="album">
          Фото<span v-if="imagesReady && total" class="count"> {{ loaded }}/{{ total }}</span>
        </button>
        <StoryCheck :key="current.slug + '-check'" :page="page" :fetch-check="() => load(current!.slug + '-check').catch(fetchTranslation)" :fields="fields" @answer="updateAnswer" />
      </nav>
      <button class="how" aria-haspopup="dialog" @click="help?.showModal()">Как пользоваться</button>
      <button :disabled="page <= 1" aria-label="Предыдущая страница" @click="jump(page - 1)">←</button>
      <span>{{ page }} / {{ current.pages }}</span>
      <button :disabled="page >= current.pages" aria-label="Следующая страница" @click="jump(page + 1)">→</button>
    </template>
  </div>
  <p v-if="error" role="alert">
    Не удалось загрузить {{ current ? 'историю' : 'список историй' }}.
    <button @click="getCatalog">Повторить</button>
  </p>
  <div v-else-if="!catalog || (current && !source)" class="loading" role="status">
    <strong>{{ stage }}</strong>
    <progress :value="total ? loaded : undefined" :max="total || 1" :aria-label="stage" />
    <small v-if="loaded">{{ Math.ceil(loaded / 1024) }} КБ<span v-if="total"> из {{ Math.ceil(total / 1024) }} КБ</span></small>
  </div>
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
    <aside aria-label="Об истории">
      <button class="book-cover" aria-label="Открыть обложку" :disabled="!photos.length" @click="showPhoto(0)">
        <img v-if="picture(1)" :src="picture(1)" alt="">
        <span>
          <small>{{ current.series }} · {{ current.series === 'Тайны Сеула' ? 'Дело' : 'История' }} {{ current.number }}</small>
          <strong lang="ko">{{ current.ko }}</strong>
        </span>
      </button>
      <div class="notebook">
        <div v-if="loaded < total" class="pictures">
          <small>Иллюстрации · {{ loaded }} из {{ total }}</small>
          <progress :value="loaded" :max="total" aria-label="Иллюстрации" />
          <button v-if="missing" @click="illustrations(true)">Догрузить картинки</button>
        </div>
        <p class="synopsis">{{ current.description }}</p>
        <h2>Что выяснить</h2>
        <ol>
          <li v-for="(question, i) in current.questions" :key="question">
            <span aria-hidden="true">{{ String(i + 1).padStart(2, '0') }}</span>
            {{ question }}
          </li>
        </ol>
        <button class="version" @click="jump(current.pages)">
          Моя версия
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12h16m-7-7 7 7-7 7"/></svg>
        </button>
        <label class="notes" for="story-notes">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l4 4M4 20l5-1L21 7a3 3 0 0 0-4-4L5 15z"/></svg>
          Заметки
        </label>
        <textarea
          id="story-notes" v-model="notes" rows="4"
          placeholder="Новые слова, детали и догадки…"
          @input="remember(current.slug + '_notes', ($event.target as HTMLTextAreaElement).value)"
        />
        <p class="hint">{{ storageError ? 'Браузер не сохраняет записи.' : 'Ответы, заметки и страница сохраняются в этом браузере.' }}</p>
        <button class="clear-writing" @click="clearWriting">
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15m-8 4v7m4-7v7"/></svg>
          Очистить ответы и заметки
        </button>
      </div>
    </aside>
  </div>
  <p v-else-if="reading" role="status">Такой истории нет на полке.</p>
  <div v-else class="cards">
    <div v-if="filters.length > 2" class="genres" role="group" aria-label="Жанр истории">
      <button
        v-for="filter in filters" :key="filter.series" type="button"
        :aria-pressed="selectedSeries === filter.series" @click="selectSeries(filter.series)"
      >{{ filter.label }} <span>{{ filter.count }}</span></button>
    </div>
    <p v-if="!catalog.length">Здесь появятся учебные истории.</p>
    <RouterLink v-for="item in visibleStories" :key="item.slug" class="story" :to="{ path: '/korean/story', query: { id: item.slug } }">
      <img v-cover="item.cover" loading="lazy" decoding="async" alt="" />
      <div>
        <small>{{ item.series }} · Дело {{ item.number }}</small>
        <h2>{{ item.title }}</h2>
        <span>{{ item.ko }} · {{ item.pages }} стр.</span>
        <p>{{ item.description }}</p>
        <strong>Открыть историю →</strong>
      </div>
    </RouterLink>
  </div>
  <Teleport to="body">
    <dialog ref="preview" class="story-preview" aria-label="Иллюстрация" @close="photoIndex = -1"
      @keydown.left.prevent="showPhoto(photoIndex - 1)" @keydown.right.prevent="showPhoto(photoIndex + 1)">
      <div class="photo-tools" role="group" aria-label="Просмотр фото">
        <button class="arrow" aria-label="Предыдущее фото" :disabled="photoIndex <= 0" @click="showPhoto(photoIndex - 1)">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg>
        </button>
        <span aria-live="polite">{{ photoIndex + 1 }} / {{ photos.length }}</span>
        <button class="arrow" aria-label="Следующее фото" :disabled="photoIndex >= photos.length - 1" @click="showPhoto(photoIndex + 1)">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>
        </button>
        <button :aria-pressed="fullSize" @click="fullSize = !fullSize">{{ fullSize ? 'Вписать' : '100%' }}</button>
        <button class="dismiss" aria-label="Закрыть" autofocus @click="preview?.close()">
          <svg aria-hidden="true" viewBox="0 0 24 24"><path d="M6 6l12 12M6 18L18 6"/></svg>
          <span>Закрыть</span>
        </button>
      </div>
      <button v-if="missing && !illustration" @click="illustrations(true)">Загрузить ещё раз</button>
      <p v-else-if="!illustration" role="status">Загружаю фото…</p>
      <button v-else class="canvas" aria-label="Закрыть иллюстрацию" @click="preview?.close()">
        <img :key="photoIndex" :class="{ fullSize }" :src="illustration" :alt="photo?.alt">
      </button>
    </dialog>
    <dialog v-if="current" ref="help" class="instructions" aria-labelledby="story-help"
      @click.self="help?.close()">
      <div class="guide">
        <div class="artwork">
          <img v-if="picture(1)" :src="picture(1)" alt="">
          <strong>{{ current.title }}</strong>
        </div>
        <div class="steps">
          <header>
            <h2 id="story-help">Как пользоваться</h2>
            <button aria-label="Закрыть" autofocus @click="help?.close()">
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg>
            </button>
          </header>
          <ol>
            <li><b>Сцены</b>Начни со второй страницы. В оглавлении на третьей выбери сцену или листай книгу стрелками.</li>
            <li><b>Читать</b>Выбери «한국어» для оригинала или «Русский» для перевода. Потяни разделитель между фото и текстом, чтобы изменить ширину колонок. Размер шрифта настрой ползунком «Текст» внизу. Кнопка «Aa» быстро переключает размер между 22 и 28 пикселями.</li>
            <li><b>Фото</b>Нажми на иллюстрацию. Листай стрелками, выбери «100%» для увеличения или «Вписать», чтобы увидеть весь кадр.</li>
            <li><b>Самопроверка</b>Пиши ответ в самопроверке или под вопросом в книге. Посмотри подсказки, открой перевод или сверься с ключом, если он есть.</li>
          </ol>
          <p class="resize-tip">Потяни разделитель между книгой и заметками. Двойной щелчок вернёт исходную ширину.</p>
          <p class="save">{{ storageError ? 'Браузер не сохраняет записи. Скопируй ответы перед выходом.' : 'Страница, ответы и заметки сохраняются только в этом браузере.' }}</p>
          <button class="back" @click="help?.close()">Вернуться к книге</button>
        </div>
      </div>
    </dialog>
  </Teleport>
</template>

<style scoped>
.story-preview { border: 0; padding: 0; width: 100vw; height: 100dvh; max-width: none; max-height: none; background: #10222b; }
.story-preview[open] { display: flex; flex-direction: column; }
/* Окно вынесено за пределы темы читалки через Teleport. */
.story-preview { color: #f5fafb; font: 600 15px/1.3 system-ui, sans-serif; text-align: center; }
.photo-tools {
  display: flex; align-items: center; justify-content: center; flex-wrap: wrap;
  gap: 10px; padding: max(10px, env(safe-area-inset-top)) 8px 10px;
  background: #162f39; border-bottom: 1px solid #37515a;
}
.photo-tools > span { min-width: 62px; font-variant-numeric: tabular-nums; white-space: nowrap; }
.story-preview button:not(.canvas) {
  display: inline-flex; align-items: center; justify-content: center; gap: 6px;
  min-height: 44px; min-width: 44px; padding: 0 15px; border-radius: 22px;
  border: 1px solid #64808a; background: #284853; color: #fff;
}
.story-preview button:is(.arrow, .dismiss) { padding: 0; }
.story-preview .dismiss span { padding-right: 14px; }
.story-preview .dismiss svg { margin-left: 12px; }
.photo-tools svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
.story-preview button[aria-pressed="true"] { background: #a4e7da; border-color: #a4e7da; color: #112f30; }
.story-preview button:not(.canvas):enabled:hover { background: #416773; color: white; }
.story-preview button:focus-visible { outline: 2px solid #96ebd5; outline-offset: 2px; }
.story-preview > button:not(.canvas) { align-self: center; margin: 20px; }
@media (max-width: 430px) {
  .photo-tools { gap: 6px; font-size: 14px; }
  .photo-tools > span { min-width: 54px; }
  .story-preview .dismiss span { display: none; }
  .story-preview .dismiss svg { margin: 0; }
  .story-preview button[aria-pressed] { padding: 0 10px; }
}
.story-preview .canvas { display: flex; flex: 1; min-height: 0; overflow: auto; overscroll-behavior: contain; border: 0; padding: 0; border-radius: 0; background: transparent; cursor: zoom-out; }
.story-preview img { flex: none; margin: auto; width: auto; height: auto; max-width: 100%; max-height: 100%; object-fit: contain; }
.story-preview img.fullSize { max-width: none; max-height: none; }
.loading { display: grid; gap: 12px; margin: 12vh auto; width: min(440px, 100%); box-sizing: border-box; padding: 26px; border-radius: 22px; background: var(--surface); border: 1px solid var(--line); }
progress { display: block; width: 100%; height: 12px; accent-color: #25645d; }
.pictures { margin-block: 10px; }

.instructions { width: min(94vw, 940px); max-width: none; max-height: 92dvh; padding: 0; margin: auto; border: 0; border-radius: 24px; background: #fffefa; color: #203839; font: 16px/1.48 system-ui, sans-serif; overscroll-behavior: contain; }
.instructions::backdrop { background: #122930a8; backdrop-filter: blur(7px); }
.guide { display: grid; grid-template-columns: 36% 1fr; }
.artwork { position: relative; background: #235d59; }
.artwork img { position: absolute; width: 100%; height: 100%; object-fit: cover; object-position: center 32%; }
.artwork strong { position: absolute; inset: auto 0 0; padding: 76px 26px 26px; font-size: 24px; line-height: 1.2; color: white; background: linear-gradient(transparent, #0d252be6); }
.steps { padding: clamp(18px, 3vw, 34px); }
.steps header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.steps h2 { font-size: clamp(20px, 3vw, 28px); letter-spacing: -.035em; }
.steps header button { display: grid; place-items: center; width: 44px; height: 44px; padding: 0; border: none; border-radius: 50%; background: #edf3ee; }
.steps svg { width: 20px; height: 20px; stroke: currentColor; stroke-width: 2; stroke-linecap: round; }
.steps ol { padding: 0; margin: 20px 0; list-style: none; counter-reset: step; }
.steps li { position: relative; margin-bottom: 15px; padding-left: 46px; }
.steps li::before { counter-increment: step; content: counter(step, decimal-leading-zero); position: absolute; left: 0; top: 0; display: grid; place-items: center; width: 34px; height: 34px; border-radius: 11px; background: #e4f1eb; color: #1c625a; font-size: 14px; font-weight: 700; }
.steps b { display: block; color: #155950; font-size: 17px; }
.steps p { font-size: 14px; color: #475f60; }
.steps .save { background: #f5f3e9; padding: 12px 16px; border-radius: 14px; }
.steps .back { border: none; background: #1b625b; color: white; width: 100%; padding: 12px; font-weight: 600; }
.steps button:hover { filter: brightness(.93); }
@media (max-width: 740px) {
  .guide { grid-template-columns: 1fr; }
  .artwork { height: 170px; }
  .artwork img { object-position: center 26%; }
  .artwork strong { font-size: 20px; padding: 48px 18px 14px; }
}
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(345px, 100%), 1fr)); gap: 18px; }
.genres { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: 8px; }
.genres button { display: inline-flex; gap: 8px; align-items: center; padding: 9px 14px; border-radius: 22px; font-size: 15px; font-weight: 600; }
.genres button[aria-pressed=true] { background: #354d80; border-color: #354d80; color: white; }
.genres span { font-size: 13px; font-variant-numeric: tabular-nums; opacity: .85; }
.story, aside { background: var(--surface); border: 1px solid var(--line); border-radius: 20px; overflow: hidden; color: inherit; line-height: 1.55; }
.story { text-decoration: none; transition: transform .18s; }
.story:hover { transform: translateY(-2px); border-color: var(--gold); }
.story img { width: 100%; aspect-ratio: 1.6; display: block; object-fit: cover; object-position: center 26%; }
.story div { padding: clamp(14px, 2vw, 26px); }
small, .story span, .hint { color: var(--muted); font-size: 13px; }
h2 { font-size: 23px; margin: 6px 0; line-height: 1.2; }
p, li { margin: 10px 0; }
ol { padding-left: 22px; }
.count { font-size: .85em; font-variant-numeric: tabular-nums; }
.actions { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.toolbar { flex-wrap: wrap; display: flex; align-items: center; gap: 8px; margin-bottom: 12px; }
.toolbar h1 { margin: 0 auto 0 12px; font-size: clamp(18px, 2vw, 26px); line-height: 1.25; }
.toolbar a { color: inherit; }
button { padding: 7px 12px; border: 1px solid var(--line); border-radius: 14px; background: var(--surface); font: inherit; cursor: pointer; color: inherit; }
button:hover { border-color: var(--gold); }
button:disabled { opacity: .4; }
.book-cover { position: relative; display: block; width: 100%; min-height: 156px; aspect-ratio: 2.15; padding: 0; border: 0; border-radius: 0; overflow: hidden; background: #20534f; text-align: left; cursor: zoom-in; }
.book-cover img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center 26%; }
.book-cover span { display: flex; flex-direction: column; justify-content: flex-end; gap: 2px; position: absolute; inset: 0; padding: 16px 6%; color: white; background: linear-gradient(transparent 27%, #10252bdf); }
.book-cover small { font-size: 13px; font-weight: 600; color: white; }
.book-cover strong { font-size: clamp(18px, 2vw, 26px); line-height: 1.25; word-break: keep-all; }
.book-cover:focus-visible { outline: 3px solid #73d5c2; outline-offset: -4px; }
.notebook { padding: 0 6% 20px; }
.synopsis { margin: 0 0 18px; padding: 18px 0; border-bottom: 1px solid var(--line); }
.notebook h2, .notes { font-size: 20px; letter-spacing: -.025em; font-weight: 700; }
.notebook ol { list-style: none; padding: 0; margin: 16px 0 20px; }
.notebook li { display: flex; gap: 12px; align-items: baseline; margin: 12px 0; line-height: 1.45; }
.notebook li span { flex: none; width: 31px; border-radius: 10px; text-align: center; background: #e4f2ec; color: #15574e; font: 650 13px/31px system-ui, sans-serif; }
.version, .notes, .clear-writing { display: flex; align-items: center; gap: 9px; }
.notebook svg { flex: none; width: 19px; height: 19px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
.version { width: 100%; justify-content: space-between; padding: 11px 18px; background: #1b625b; color: white; border: 0; font-weight: 600; }
.version:hover { background: #134e48; }
.notes { margin: 24px 0 10px; }
#story-notes { display: block; box-sizing: border-box; width: 100%; min-height: 120px; resize: vertical; padding: 12px 14px; border: 1px solid var(--line); border-radius: 14px; background: color-mix(in srgb, currentColor 3%, transparent); color: inherit; font: inherit; line-height: 1.55; }
#story-notes:focus { outline: 2px solid #6ab4a5; outline-offset: 1px; }
.clear-writing { width: 100%; justify-content: center; padding: 12px 0; margin-top: 16px; border: 0; border-top: 1px solid var(--line); border-radius: 0; font-size: 14px; color: color-mix(in srgb, #cc5252 70%, currentColor); background: transparent; }
.clear-writing:hover { text-decoration: underline; }
.reader { display: grid; grid-template-columns: minmax(0, var(--split)) 24px minmax(0, 1fr); height: calc(100dvh - 92px); min-height: 380px; }
iframe { width: 100%; height: 100%; border: 0; border-radius: 16px; background: white; }
aside { overflow: auto; overflow-wrap: anywhere; }
[role=separator] { display: grid; place-items: center; cursor: col-resize; touch-action: none; }
[role=separator]::before { content: ''; width: 5px; height: 74px; border-radius: 6px; background: var(--muted); }
[role=separator]:hover::before, .dragging [role=separator]::before { background: var(--gold); }
.dragging { user-select: none; }
.dragging iframe { pointer-events: none; }
@media (max-width: 760px) {
  .toolbar { flex-wrap: wrap; }
  .actions { order: 3; width: 100%; }
  .actions :deep(button) { font-size: 13px; padding: 7px 9px; }
  .toolbar .how { order: 2; font-size: 14px; }
  .resize-tip { display: none; }
  .toolbar h1 { order: 1; width: 100%; margin: 4px 0; }
  .toolbar a { margin-right: auto; }
  .reader { display: flex; flex-direction: column; height: auto; gap: 12px; }
  [role=separator] { display: none; }
  iframe { height: 72dvh; }
}
</style>
