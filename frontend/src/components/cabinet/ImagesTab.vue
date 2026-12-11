<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'
import ImageRow from '@/components/cabinet/ImageRow.vue'
import ImageTagManager from '@/components/cabinet/ImageTagManager.vue'
import ImageViewer from '@/components/cabinet/ImageViewer.vue'
import { dragSort } from '@/lib/dragdrop'
import { errText } from '@/lib/http'
import GrammarTagPicker from '@/components/cabinet/GrammarTagPicker.vue'
import TagInput from '@/components/cabinet/TagInput.vue'
import TrashPanel from '@/components/cabinet/TrashPanel.vue'
import { useAllTags } from '@/composables/useAllTags'
import { useToastStore } from '@/stores/toast'
import { askTokenDo } from '@/composables/useConfirm'
import { ALLOWED, formatSize, useImagesStore, type ImageItem } from '@/stores/images'
import { useProgressStore } from '@/stores/progress'
import { searchPrivateRemote } from '@/data/korean/search'

const store = useImagesStore()
const progress = useProgressStore()
const toast = useToastStore()
const allTags = useAllTags(true)
const uploadTags = ref<string[]>([])
/** блок загрузки (зона, теги, грамматика) можно спрятать, чтобы он не занимал место: выбор помнится */
const UPLOAD_HIDDEN_KEY = 'images_upload_hidden'
const uploadOpen = ref(true)
function toggleUpload() {
  uploadOpen.value = !uploadOpen.value
  try { localStorage.setItem(UPLOAD_HIDDEN_KEY, uploadOpen.value ? '' : '1') } catch { /* без запоминания */ }
}
/** вид библиотеки: плитки или список (в списке название, описание и теги каждой картинки сразу видны и правятся на месте); выбор помнится */
const VIEW_KEY = 'images_view'
const view = ref<'grid' | 'list'>('grid')
function setView(v: 'grid' | 'list') {
  view.value = v
  try { localStorage.setItem(VIEW_KEY, v) } catch { /* без запоминания */ }
}
/** сколько плиток в ряд (2–7); 0 = само по ширине окна; выбор помнится */
const COLS_KEY = 'images_cols'
const COLS_MIN = 2
const COLS_MAX = 7
const cols = ref(0)
function setCols(raw: string) {
  const n = Math.round(Number(raw))
  cols.value = raw.trim() && Number.isFinite(n) ? Math.min(COLS_MAX, Math.max(COLS_MIN, n)) : 0
  try { localStorage.setItem(COLS_KEY, String(cols.value)) } catch { /* без запоминания */ }
}
/** открыт список всех тегов картинок (кнопка «Теги» над строками списка) */
const tagsOpen = ref(false)
/** подсказки при вводе тегов: сначала самые частые у картинок, потом остальное (пройденная грамматика, теги заметок) */
const suggestTags = computed(() => [...new Set([...imageTags.value, ...allTags.value])])
/** раскрыт выбор пройденной грамматики для новых картинок */
const gramNew = ref(false)
const tagFilter = ref('')
const imageTags = computed(() => [...store.tagCounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru')).map(([t]) => t))
const errors = ref<string[]>([])
const status = ref('')
const busy = ref(false)
const dragging = ref(false)
const failed = ref(false)

/** Адреса миниатюр: подставляются по мере загрузки. */
const thumbs = ref<Record<string, string>>({})
async function showThumb(it: ImageItem) {
  if (thumbs.value[it.id]) return
  try {
    thumbs.value[it.id] = await store.blobUrl(it.id, 'thumb')
  } catch {
    /* миниатюра не загрузилась: останется заглушка */
  }
}

onMounted(async () => {
  try {
    uploadOpen.value = localStorage.getItem(UPLOAD_HIDDEN_KEY) !== '1'
    view.value = localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid'
    const c = Number(localStorage.getItem(COLS_KEY))
    cols.value = c >= COLS_MIN && c <= COLS_MAX ? c : 0
    shownCount.value = pageSize.value
  } catch { /* без запоминания */ }
  try {
    await store.load()
  } catch (e) {
    failed.value = true
    errors.value = [errText(e)]
  }
})
/** Загрузка по очереди: сначала проверка на сайте, потом отправка; ошибки по каждому файлу отдельно. */
async function upload(list: FileList | File[] | null) {
  const files = [...(list ?? [])]
  if (!files.length || busy.value) return
  busy.value = true
  errors.value = []
  let done = 0
  for (const f of files) {
    status.value = `Загружаю ${done + 1} из ${files.length}: ${f.name}`
    const problem = store.check(f)
    if (problem) {
      errors.value.push(problem)
      continue
    }
    try {
      await store.upload(f, '', 'gallery', uploadTags.value)
      done++
    } catch (e) {
      errors.value.push(`${f.name}: ${errText(e)}`)
    }
  }
  status.value = done ? `Загружено: ${done}` : ''
  if (done) toast.ok(done === 1 ? 'Картинка загружена' : `Загружено картинок: ${done}`)
  if (errors.value.length) toast.error(errors.value[0]!)
  busy.value = false
}

function onPick(e: Event) {
  const input = e.target as HTMLInputElement
  void upload(input.files)
  input.value = ''
}
function onDrop(e: DragEvent) {
  dragging.value = false
  void upload(e.dataTransfer?.files ?? null)
}

/* ---------- поиск и фильтр по дате ---------- */
const query = ref('')
const remoteImageIds = ref<string[] | null>(null)
let searchTimer: ReturnType<typeof setTimeout> | undefined
let searchRequest = 0
const from = ref('')
const to = ref('')
const startOf = (d: string) => new Date(d + 'T00:00:00').getTime()
const filtered = computed(() => {
  const q = query.value.trim().toLowerCase()
  const a = from.value ? startOf(from.value) : -Infinity
  const b = to.value ? startOf(to.value) + 86_400_000 : Infinity
  // совпадение по подстроке главное, индекс добавляет найденное с опечатками
  const remote = new Set(q ? remoteImageIds.value ?? [] : [])
  return store.items.filter(it => it.created >= a && it.created < b && (!tagFilter.value || it.tags.includes(tagFilter.value)) && (!q || remote.has(it.id) || `${it.caption} ${it.description} ${it.name} ${it.tags.join(' ')}`.toLowerCase().includes(q)))
})
/**
 * Показываем по частям, чтобы страница не тормозила: 21 плитка (три ряда) или 10 строк списка; дальше подгружается само,
 * когда доходишь до конца (`IntersectionObserver` на метке под списком). Миниатюры тоже грузятся только у показанных.
 */
const pageSize = computed(() => (view.value === 'list' ? 10 : cols.value ? Math.ceil(21 / cols.value) * cols.value : 21))
const shownCount = ref(21)
const shown = computed(() => filtered.value.slice(0, shownCount.value))
const hasMore = computed(() => shownCount.value < filtered.value.length)
/** сменился поиск, фильтр или вид: начинаем с первой порции (удаление и перестановка картинок счётчик не сбрасывают) */
watch([query, from, to, tagFilter, view, cols], () => { shownCount.value = pageSize.value })
watch(shown, items => items.forEach(showThumb), { immediate: true })
const sentinel = ref<HTMLElement | null>(null)
let io: IntersectionObserver | undefined
function observeEnd() {
  io?.disconnect()
  if (sentinel.value) io?.observe(sentinel.value)
}
onMounted(() => {
  if (typeof IntersectionObserver === 'undefined') return
  io = new IntersectionObserver(entries => {
    if (entries.some(e => e.isIntersecting) && hasMore.value) shownCount.value += pageSize.value
  }, { rootMargin: '300px 0px' })
  observeEnd()
})
// после каждой порции метку наблюдаем заново: если конец списка всё ещё на виду, загрузится следующая порция
watch([sentinel, shownCount], () => void nextTick(observeEnd), { flush: 'post' })
const filtering = computed(() => !!(query.value.trim() || from.value || to.value || tagFilter.value))
function resetFilter() {
  query.value = from.value = to.value = tagFilter.value = ''
}

watch(query, value => {
  clearTimeout(searchTimer)
  remoteImageIds.value = null
  const request = ++searchRequest
  if (!value.trim()) return
  searchTimer = setTimeout(async () => {
    const reply = await searchPrivateRemote(value, 'image', progress.bearer)
    if (request === searchRequest && reply) remoteImageIds.value = reply.hits.map(hit => hit.id.slice('image:'.length))
  }, 180)
})
onBeforeUnmount(() => { stopSort(); io?.disconnect(); store.release(); clearTimeout(searchTimer); searchRequest++ })

/* ---------- свой порядок: картинки двигаются, порядок сохраняется на сервере ---------- */
const grid = ref<HTMLElement | null>(null)
let stopSort = () => {}
/** Двигать можно, пока видны все картинки: при поиске и фильтре «место» в общем порядке неясно */
const movable = computed(() => !filtering.value && store.items.length > 1)
async function saveOrder() {
  try {
    await store.saveOrder()
  } catch (e) {
    toast.error(`Порядок не сохранился: ${errText(e)}`)
    await store.load()
  }
}
function setupSort() {
  stopSort()
  stopSort = () => {}
  if (!grid.value || !movable.value || view.value !== 'grid') return
  stopSort = dragSort({
    items: grid.value.querySelectorAll('.im-card'),
    slot: t => t.parentElement!,
    idOf: t => t.dataset.id!,
    // мышью тянется сама картинка, пальцем и пером значок ⠿ (иначе картинка мешала бы прокручивать страницу)
    handle: window.matchMedia('(pointer: fine)').matches ? '.im-thumb' : '.im-grip',
    onMove: (id, overId, after) => store.move(id, overId, after),
    onEnd: () => void saveOrder(),
  })
}
/** Набор показанных картинок и «можно ли двигать» (не порядок: иначе каждая перестановка пересоздавала бы перетаскивание под рукой) */
const sortKey = computed(() => `${movable.value}|${shown.value.map(i => i.id).sort().join()}`)
watch([sortKey, grid], () => void nextTick(setupSort), { flush: 'post' })

const when = (t: number) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })

/* ---------- просмотр: окно `ImageViewer.vue` листает по показанным картинкам ---------- */
const openId = ref<string | null>(null)
function onRemoved() {
  if (showTrash.value) void openTrash()
}

/* ---------- корзина ---------- */
const showTrash = ref(false)
const trashLoading = ref(false)
const trashError = ref('')
async function openTrash() {
  trashLoading.value = true
  trashError.value = ''
  try {
    await store.loadTrash()
    store.trash.forEach(showThumb)
  } catch (e) {
    trashError.value = errText(e)
  } finally {
    trashLoading.value = false
  }
}
function toggleTrash() {
  showTrash.value = !showTrash.value
  if (showTrash.value) void openTrash()
}
async function restore(id: string) {
  try {
    await store.restore(id)
    toast.ok('Картинка возвращена')
  } catch (e) {
    toast.error(errText(e))
  }
}
async function purge(id: string) {
  const it = store.trash.find(i => i.id === id)
  const done = await askTokenDo(
    { title: `Удалить картинку «${it?.caption || it?.name || ''}» навсегда?`, text: 'Файл и копия на Диске будут стёрты, вернуть нельзя. Введите свой токен, чтобы подтвердить.', ok: 'Удалить навсегда' },
    token => store.purge(id, token),
  )
  if (done) {
    delete thumbs.value[id]
    toast.ok('Картинка удалена навсегда')
  }
}
</script>

<template>
  <div class="cb-body im">
    <div class="im-usage">
      <slot name="back" />
      <button type="button" class="im-uptoggle" :aria-expanded="uploadOpen" aria-controls="im-up" @click="toggleUpload">{{ uploadOpen ? 'Скрыть загрузку' : 'Загрузить картинки' }}</button>
      <span>{{ store.items.length }} шт. · занято {{ formatSize(store.used) }} (подробнее в «Настройках»)</span>
      <span v-if="!busy && status" class="im-ok">{{ status }}</span>
      <span class="nt-bin im-bin">
        <button type="button" :class="{ on: showTrash }" :aria-expanded="showTrash" @click="toggleTrash">Корзина{{ store.trashLoaded ? ` (${store.trash.length})` : '' }}</button>
      </span>
    </div>
    <div id="im-up" class="im-up" :class="{ shut: !uploadOpen }" :inert="!uploadOpen">
      <div class="im-up-in">
        <label class="im-drop" :class="{ on: dragging }" @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="onDrop">
          <input type="file" multiple :accept="ALLOWED.join(',')" :disabled="busy" @change="onPick" />
          <b>{{ busy ? status : 'Перетащите картинки сюда или нажмите, чтобы выбрать' }}</b>
          <small>JPEG, PNG, GIF, WebP · до {{ formatSize(store.maxFile) }} каждая</small>
        </label>

        <RouterLink to="/upload" class="im-bulk">Массовая загрузка: много картинок сразу, у каждой свои теги и описание →</RouterLink>

        <TagInput v-model="uploadTags" :suggestions="allTags" label="Теги для новых картинок (необязательно)" />
        <div class="im-gram">
          <button type="button" class="im-gbtn" :class="{ on: gramNew }" :aria-expanded="gramNew" @click="gramNew = !gramNew">{{ gramNew ? 'Скрыть грамматику' : 'Выбрать грамматику' }}</button>
          <GrammarTagPicker v-if="gramNew" v-model="uploadTags" />
        </div>
      </div>
    </div>

    <ul v-if="errors.length" class="im-err">
      <li v-for="e in errors" :key="e">{{ e }}</li>
    </ul>

    <div v-if="store.items.length" class="im-filter">
      <input v-model="query" class="im-q" placeholder="Поиск по названию и описанию" aria-label="Поиск по картинкам" />
      <label>с <input v-model="from" type="date" :max="to || undefined" aria-label="Дата от" /></label>
      <label>по <input v-model="to" type="date" :min="from || undefined" aria-label="Дата до" /></label>
      <button v-if="filtering" type="button" class="plain" @click="resetFilter">Сбросить</button>
      <span class="im-found">{{ filtering ? `Найдено: ${filtered.length} из ${store.items.length}` : '' }}</span>
      <span class="im-views" role="group" aria-label="Вид библиотеки">
        <button type="button" :class="{ on: view === 'grid' }" :aria-pressed="view === 'grid'" title="Плитки" @click="setView('grid')">▦ Плитки</button>
        <button type="button" :class="{ on: view === 'list' }" :aria-pressed="view === 'list'" title="Список: названия, описания и теги подряд" @click="setView('list')">☰ Список</button>
      </span>
    </div>

    <div v-if="imageTags.length" class="tg-filter">
      <button v-for="t in imageTags" :key="t" type="button" class="tg-tag" :class="{ on: tagFilter === t }" @click="tagFilter = tagFilter === t ? '' : t">#{{ t }}</button>
    </div>

    <TrashPanel v-if="showTrash" noun="Картинки" :items="store.trash.map(i => ({ id: i.id, title: i.caption || i.name, sub: formatSize(i.size), deletedAt: i.deletedAt }))" :loading="trashLoading" :error="trashError" @restore="restore" @purge="purge">
      <template #thumb="{ item }"><img v-if="thumbs[item.id]" class="tr-thumb" :src="thumbs[item.id]" alt="" /><span v-else class="tr-thumb"></span></template>
    </TrashPanel>

    <p v-if="failed" class="cb-empty">Не получилось загрузить список картинок. Проверьте связь и обновите страницу.</p>
    <p v-else-if="store.loaded && !store.items.length" class="cb-empty">Картинок пока нет. Загрузите первую.</p>
    <p v-else-if="store.items.length && !filtered.length" class="cb-empty">Ничего не найдено. Попробуйте другое слово или уберите фильтр.</p>

    <p v-if="view === 'grid' && store.items.length" class="im-sorthint">
      <template v-if="movable">Картинки можно двигать: тяни за картинку (на телефоне за значок ⠿), порядок сохранится. </template>
      <label class="im-cols">Показывать по
        <input type="number" :min="COLS_MIN" :max="COLS_MAX" step="1" inputmode="numeric" placeholder="авто" :value="cols || ''" aria-label="Сколько картинок в ряд, от 2 до 7" @change="setCols(($event.target as HTMLInputElement).value)">
        в ряд</label>
    </p>
    <div v-if="view === 'list' && store.items.length" class="ir-bar">
      <button type="button" class="ir-tagbtn" :class="{ on: tagsOpen }" :aria-expanded="tagsOpen" @click="tagsOpen = !tagsOpen">Теги{{ imageTags.length ? ` (${imageTags.length})` : '' }}</button>
      <span class="ir-bar-note">Все теги картинок в окне: переименовать или убрать у всех сразу</span>
    </div>
    <ImageTagManager v-if="view === 'list' && tagsOpen" @close="tagsOpen = false" />
    <ul v-if="view === 'list'" class="ir-list">
      <ImageRow v-for="it in shown" :key="it.id" :item="it" :thumb="thumbs[it.id]" :suggestions="suggestTags" @open="openId = $event" />
    </ul>
    <ul v-else ref="grid" class="im-grid" :class="{ fixed: cols }" :style="cols ? { '--im-cols': cols } : undefined">
      <li v-for="it in shown" :key="it.id" class="im-slot">
        <div class="im-card" :class="{ sort: movable }" :data-id="it.id">
          <button class="im-thumb" :aria-label="`Открыть ${it.caption || it.name}`" @click="openId = it.id">
            <img v-if="thumbs[it.id]" :src="thumbs[it.id]" :alt="it.caption || it.name" loading="lazy" draggable="false" />
            <span v-else class="im-wait">…</span>
            <!-- описание и теги видны только при наведении и только если заполнены: все карточки одного размера -->
            <span v-if="it.description || it.tags.length" class="im-hover">
              <span v-if="it.description" class="im-hd">{{ it.description }}</span>
              <span v-if="it.tags.length" class="im-ht"><i v-for="t in it.tags" :key="t">#{{ t }}</i></span>
            </span>
          </button>
          <button v-if="movable" type="button" class="im-grip" aria-label="Перетащить картинку" title="Потяни, чтобы поменять порядок">⠿</button>
          <div class="im-meta">
            <b>{{ it.caption || it.name }}</b>
            <small>{{ when(it.created) }}</small>
          </div>
        </div>
      </li>
    </ul>

    <p v-if="hasMore" ref="sentinel" class="im-more">Показано {{ shown.length }} из {{ filtered.length }}, дальше подгружается само…</p>
    <p v-else-if="filtered.length > pageSize" class="im-more">Показаны все: {{ filtered.length }}</p>

    <ImageViewer v-model="openId" :items="filtered" @removed="onRemoved" />
  </div>
</template>
