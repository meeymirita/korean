<script setup lang="ts">
/**
 * Массовая загрузка картинок (/upload): перетащить сразу много файлов, у каждого теги и описание, потом «Загрузить» одной кнопкой.
 * Картинки попадают в библиотеку «Картинки» (kind gallery; страницы «Слова» и «Грамматика», кнопка «Картинки»). Ссылка сюда — внутри библиотеки.
 * Одна колонка (с 2026-12-11): сверху загрузка, потом действия с выбранными и сетка карточек; теги можно нажимать из пройденной грамматики (`GrammarTagPicker`).
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, onBeforeRouteLeave } from 'vue-router'
import AuthGate from '@/components/AuthGate.vue'
import GrammarTagPicker from '@/components/cabinet/GrammarTagPicker.vue'
import TagInput from '@/components/cabinet/TagInput.vue'
import { askConfirm } from '@/composables/useConfirm'
import { useAllTags } from '@/composables/useAllTags'
import { errText } from '@/lib/http'
import { dragSort, moveId } from '@/lib/dragdrop'
import { cleanTags } from '@/lib/tags'
import { ALLOWED, MAX_DESCRIPTION, UploadLimitError, formatSize, useImagesStore } from '@/stores/images'
import { useProgressStore } from '@/stores/progress'
import { useToastStore } from '@/stores/toast'

/** Сколько файлов можно положить в список за раз. */
const MAX_FILES = 100
const BACK = '/korean/words?view=images'

const progress = useProgressStore()
const store = useImagesStore()
const toast = useToastStore()
/** Подсказки тегов при вводе: сначала пройденная грамматика, потом теги заметок, картинок и календаря */
const suggest = useAllTags(true)

interface Row {
  key: number
  file: File
  url: string
  tags: string[]
  description: string
  picked: boolean
  /** раскрыт выбор грамматики у этой картинки */
  open: boolean
  state: 'wait' | 'busy' | 'error'
  error: string
}
const rows = ref<Row[]>([])
let nextKey = 1
const dragging = ref(false)
const busy = ref(false)
const status = ref('')
const input = ref<HTMLInputElement | null>(null)
/** «Загрузить 1 файл / 2 файла / 5 файлов» */
const filesWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? 'файл' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'файла' : 'файлов')

onMounted(async () => {
  if (!progress.unlocked || progress.role === 'guest') return
  try {
    await store.load() // занятое место и лимиты для проверки файлов
  } catch (e) {
    toast.error(errText(e))
  }
})

/* ---------- список файлов ---------- */
function addFiles(list: FileList | File[] | null) {
  const files = [...(list ?? [])]
  if (!files.length) return
  const problems: string[] = []
  let planned = rows.value.reduce((n, r) => n + r.file.size, 0)
  for (const f of files) {
    if (rows.value.length >= MAX_FILES) {
      problems.push(`за раз не больше ${MAX_FILES} файлов`)
      break
    }
    const problem = store.check(f)
    if (problem) {
      problems.push(problem)
      continue
    }
    if (store.used + planned + f.size > store.limit) {
      problems.push(`${f.name}: не хватает места`)
      continue
    }
    planned += f.size
    rows.value.push({ key: nextKey++, file: f, url: URL.createObjectURL(f), tags: [], description: '', picked: true, open: false, state: 'wait', error: '' })
  }
  if (problems.length) toast.error(problems.length === 1 ? problems[0]! : `${problems[0]} (и ещё ${problems.length - 1})`)
}
function onPick(e: Event) {
  const el = e.target as HTMLInputElement
  addFiles(el.files)
  el.value = ''
}
function onDrop(e: DragEvent) {
  dragging.value = false
  if (!busy.value) addFiles(e.dataTransfer?.files ?? null)
}
function drop(row: Row) {
  URL.revokeObjectURL(row.url)
  rows.value = rows.value.filter(r => r !== row)
}
async function clearAll() {
  if (!rows.value.length) return
  if (!(await askConfirm({ title: 'Убрать все файлы из списка?', text: 'На сервер они ещё не загружены, загруженные картинки не пострадают.', ok: 'Очистить' }))) return
  rows.value.forEach(r => URL.revokeObjectURL(r.url))
  rows.value = []
}

/* ---------- порядок карточек: тянуть за ⠿, загрузка идёт в этом порядке ---------- */
const grid = ref<HTMLElement | null>(null)
let stopSort = () => {}
function setupSort() {
  stopSort()
  stopSort = () => {}
  if (!grid.value) return
  stopSort = dragSort({
    items: grid.value.querySelectorAll('.up-item'),
    slot: t => t.parentElement!,
    idOf: t => t.dataset.key!,
    // мышью тянется сама картинка, пальцем только значок ⠿ (иначе картинка мешала бы прокручивать страницу)
    handle: window.matchMedia('(pointer: fine)').matches ? '.up-pic' : '.up-grip',
    onMove: (id, overId, after) => {
      if (busy.value) return
      const keys = moveId(rows.value.map(r => String(r.key)), id, overId, after)
      const byKey = new Map(rows.value.map(r => [String(r.key), r]))
      rows.value = keys.map(k => byKey.get(k)!)
    },
  })
}
/** Набор карточек (не их порядок: иначе каждая перестановка пересоздавала бы перетаскивание под рукой) */
const rowSet = computed(() => rows.value.map(r => r.key).sort((a, b) => a - b).join())
watch([rowSet, grid], () => void nextTick(setupSort), { flush: 'post' })
onBeforeUnmount(() => {
  stopSort()
  rows.value.forEach(r => URL.revokeObjectURL(r.url))
})

/* ---------- выбранные: теги, описание, удаление пачкой ---------- */
const picked = computed(() => rows.value.filter(r => r.picked))
const allPicked = computed({
  get: () => rows.value.length > 0 && picked.value.length === rows.value.length,
  set: v => rows.value.forEach(r => (r.picked = v)),
})
const panel = ref<'' | 'tags' | 'desc'>('')
const bulkTags = ref<string[]>([])
const bulkDesc = ref('')
function togglePanel(p: 'tags' | 'desc') {
  panel.value = panel.value === p ? '' : p
}
function applyTags() {
  if (!bulkTags.value.length) return
  for (const r of picked.value) r.tags = cleanTags([...r.tags, ...bulkTags.value])
  toast.ok(`Теги добавлены: ${picked.value.length}`)
  bulkTags.value = []
  panel.value = ''
}
function applyDesc() {
  for (const r of picked.value) r.description = bulkDesc.value.slice(0, MAX_DESCRIPTION)
  toast.ok(`Описание заполнено: ${picked.value.length}`)
  bulkDesc.value = ''
  panel.value = ''
}
function dropPicked() {
  picked.value.forEach(r => URL.revokeObjectURL(r.url))
  rows.value = rows.value.filter(r => !r.picked)
}

/* ---------- загрузка ---------- */
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms))
/** По очереди; сервер пускает 40 загрузок в минуту: на 429 ждём и пробуем тот же файл снова. Загруженные уходят из списка. */
async function uploadAll() {
  if (busy.value || !rows.value.length) return
  busy.value = true
  panel.value = ''
  const queue = rows.value.filter(r => r.state !== 'busy')
  let done = 0
  for (const [i, r] of queue.entries()) {
    r.state = 'busy'
    r.error = ''
    status.value = `Загружаю ${i + 1} из ${queue.length}`
    for (;;) {
      try {
        await store.upload(r.file, '', 'gallery', r.tags, r.description)
        done++
        drop(r)
        break
      } catch (e) {
        if (e instanceof UploadLimitError) {
          for (let s = e.retryAfter; s > 0; s--) {
            status.value = `Сервер принимает 40 картинок в минуту: продолжу через ${s} с`
            await sleep(1000)
          }
          continue
        }
        r.state = 'error'
        r.error = errText(e)
        break
      }
    }
  }
  busy.value = false
  status.value = ''
  const failed = rows.value.filter(r => r.state === 'error').length
  if (done) toast.ok(`Загружено картинок: ${done}. Они в библиотеке «Картинки» (страница «Слова»)`)
  if (failed) toast.error(`Не загрузилось: ${failed}. Причина написана у файла, можно нажать «Загрузить» ещё раз`)
}

onBeforeRouteLeave(async () => {
  if (busy.value) return askConfirm({ title: 'Загрузка ещё идёт', text: 'Если уйти, оставшиеся файлы не загрузятся.', ok: 'Уйти', danger: true })
  if (rows.value.length) return askConfirm({ title: 'Файлы не загружены', text: `В списке ${rows.value.length} — они пропадут.`, ok: 'Уйти', danger: true })
  return true
})
</script>

<template>
  <div class="study sky up">
    <AuthGate v-if="!progress.unlocked" />
    <p v-else-if="progress.role === 'guest'" class="up-box up-guest">Картинки доступны только владельцу. <RouterLink :to="BACK">Назад</RouterLink></p>
    <div v-else class="up-wrap">
      <header class="up-top">
        <RouterLink :to="BACK" class="up-back">← К картинкам</RouterLink>
        <h1>Загрузка картинок</h1>
        <p>Добавь сразу много файлов, отметь грамматику тегами и загрузи всё одной кнопкой.</p>
      </header>

      <label class="up-drop" :class="{ on: dragging, off: busy, compact: rows.length }" @dragover.prevent="dragging = true" @dragleave="dragging = false" @drop.prevent="onDrop">
        <input ref="input" type="file" multiple :accept="ALLOWED.join(',')" :disabled="busy" @change="onPick" />
        <span class="up-drop-plus" aria-hidden="true">+</span>
        <span class="up-drop-text">
          <b>{{ dragging ? 'Отпусти, чтобы добавить' : 'Перетащи картинки сюда' }}</b>
          <span>или нажми, чтобы выбрать файлы</span>
        </span>
        <small>PNG, JPG, WEBP, GIF · до {{ MAX_FILES }} файлов · до {{ formatSize(store.maxFile) }} каждый</small>
      </label>

      <section v-if="rows.length" class="up-box up-tools" aria-label="Действия с выбранными">
        <label class="up-all"><input v-model="allPicked" type="checkbox" :disabled="busy" /> Выбрано {{ picked.length }} из {{ rows.length }}</label>
        <div class="up-acts">
          <button type="button" class="up-btn" :class="{ on: panel === 'tags' }" :disabled="!picked.length || busy" @click="togglePanel('tags')">Теги и грамматика</button>
          <button type="button" class="up-btn" :class="{ on: panel === 'desc' }" :disabled="!picked.length || busy" @click="togglePanel('desc')">Описание</button>
          <button type="button" class="up-btn danger" :disabled="!picked.length || busy" @click="dropPicked">Убрать</button>
        </div>

        <div v-if="panel === 'tags'" class="up-panel">
          <p class="up-hint">Нажми на грамматику или впиши свой тег: они добавятся ко всем выбранным.</p>
          <GrammarTagPicker v-model="bulkTags" />
          <TagInput v-model="bulkTags" :suggestions="suggest" label="Свой тег и Enter" />
          <button type="button" class="up-btn main" :disabled="!bulkTags.length" @click="applyTags">Добавить к {{ picked.length }}</button>
        </div>
        <div v-else-if="panel === 'desc'" class="up-panel">
          <input v-model="bulkDesc" class="up-input" :maxlength="MAX_DESCRIPTION" placeholder="Одно описание для всех выбранных" aria-label="Описание для выбранных" @keydown.enter.prevent="applyDesc" />
          <button type="button" class="up-btn main" @click="applyDesc">Заполнить у {{ picked.length }}</button>
        </div>
      </section>

      <p v-if="!rows.length" class="up-empty">Выбранные картинки появятся здесь: у каждой можно поставить теги и описание.</p>
      <p v-if="rows.length > 1" class="up-hint">Карточки можно двигать за картинку (на телефоне за значок ⠿): загрузка пойдёт в этом порядке.</p>
      <ul v-if="rows.length" ref="grid" class="up-grid">
        <li v-for="r in rows" :key="r.key" class="up-slot">
        <div class="up-item" :data-key="r.key" :class="{ busy: r.state === 'busy', bad: r.state === 'error', off: !r.picked }">
          <div class="up-pic">
            <img :src="r.url" :alt="r.file.name" class="up-thumb" />
            <button v-if="rows.length > 1" type="button" class="up-grip" :disabled="busy" aria-label="Перетащить картинку" title="Потяни, чтобы поменять порядок">⠿</button>
            <input v-model="r.picked" type="checkbox" class="up-check" :disabled="busy" :aria-label="`Выбрать ${r.file.name}`" />
            <button type="button" class="up-x" :aria-label="`Убрать ${r.file.name}`" :disabled="r.state === 'busy'" @click="drop(r)">✕</button>
          </div>
          <div class="up-file">
            <b :title="r.file.name">{{ r.file.name }}</b>
            <small v-if="r.state === 'busy'" class="up-st">загружаю…</small>
            <small v-else-if="r.error" class="up-st bad">{{ r.error }}</small>
            <small v-else>{{ formatSize(r.file.size) }}</small>
          </div>
          <TagInput v-model="r.tags" :suggestions="suggest" label="Теги: впиши или выбери ниже" />
          <button type="button" class="up-gbtn" :class="{ on: r.open }" :aria-expanded="r.open" @click="r.open = !r.open">{{ r.open ? 'Скрыть грамматику' : 'Выбрать грамматику' }}</button>
          <GrammarTagPicker v-if="r.open" v-model="r.tags" />
          <input v-model="r.description" class="up-input" :maxlength="MAX_DESCRIPTION" placeholder="Описание (необязательно)" :aria-label="`Описание ${r.file.name}`" :disabled="r.state === 'busy'" />
        </div>
        </li>
      </ul>

      <footer v-if="rows.length" class="up-foot">
        <span class="up-status">{{ status }}</span>
        <button type="button" class="up-btn plain" :disabled="busy" @click="clearAll">Очистить всё</button>
        <button type="button" class="up-btn" :disabled="busy" @click="input?.click()">+ Добавить ещё</button>
        <button type="button" class="up-btn main big" :disabled="busy" @click="uploadAll">{{ busy ? 'Загружаю…' : `Загрузить ${rows.length} ${filesWord(rows.length)}` }}</button>
      </footer>
    </div>
  </div>
</template>

<style>
/* свой спокойный фон вместо общего: розово-голубой градиент без картинки */
.study.sky.up:not(.study-modal) { position: relative; min-height: 100vh; padding: 28px 20px 40px; background: linear-gradient(160deg, #fdeaf6 0%, #f0ebff 48%, #e4f1ff 100%) fixed; }
.up-wrap { max-width: 1040px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }
.up-top { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.up-top h1 { margin: 2px 0 0; font-size: 28px; line-height: 1.2; font-weight: 700; color: var(--ink); }
.up-top p { margin: 0; font-size: 15px; color: var(--muted); }
.up-back { font-size: 14px; font-weight: 600; color: var(--accent); text-decoration: none; }
.up-back:hover { text-decoration: underline; }

.up-box { padding: 18px 22px; background: rgba(255, 255, 255, .82); border: 1px solid #fff; border-radius: 22px; box-shadow: var(--shadow); backdrop-filter: blur(10px); color: var(--ink); }
.up-guest { max-width: 520px; margin: 80px auto; text-align: center; }

.up-drop { position: relative; display: flex; flex-direction: column; align-items: center; gap: 8px; padding: 40px 20px; text-align: center; background: rgba(255, 255, 255, .6); border: 2px dashed rgba(143, 124, 240, .55); border-radius: 24px; cursor: pointer; transition: background .2s, border-color .2s; }
.up-drop:hover, .up-drop.on { background: rgba(255, 255, 255, .9); border-color: var(--pink); }
.up-drop.off { opacity: .6; cursor: default; }
.up-drop input { position: absolute; width: 1px; height: 1px; opacity: 0; }
.up-drop-plus { display: grid; place-items: center; width: 56px; height: 56px; font-size: 34px; line-height: 1; color: #fff; background: linear-gradient(135deg, #e86bc0, #8f7cf0); border-radius: 50%; box-shadow: 0 10px 22px -10px rgba(143, 124, 240, .9); }
.up-drop-text { display: flex; flex-direction: column; gap: 2px; }
.up-drop-text b { font-size: 19px; color: var(--ink); }
.up-drop-text span { font-size: 15px; color: var(--muted); }
.up-drop small { font-size: 13px; color: var(--muted); }
.up-drop.compact { flex-direction: row; justify-content: center; gap: 14px; padding: 14px 20px; border-radius: 18px; }
.up-drop.compact .up-drop-plus { width: 40px; height: 40px; font-size: 26px; }
.up-drop.compact .up-drop-text b { font-size: 16px; }
.up-drop.compact .up-drop-text span, .up-drop.compact small { display: none; }

.up-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 12px 18px; }
.up-all { display: flex; align-items: center; gap: 10px; font-size: 15px; font-weight: 600; cursor: pointer; }
.up-acts { display: flex; flex-wrap: wrap; gap: 8px; margin-left: auto; }
.up-panel { flex: 1 0 100%; display: flex; flex-direction: column; gap: 10px; padding: 14px; background: rgba(143, 124, 240, .08); border-radius: 16px; }
.up-hint { margin: 0; font-size: 14px; color: var(--muted); }
.up-empty { margin: 30px auto; max-width: 420px; font-size: 15.5px; line-height: 1.5; text-align: center; color: var(--muted); }

.up .up-btn { display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 9px 18px; font: inherit; font-size: 14.5px; font-weight: 600; color: var(--ink); background: rgba(255, 255, 255, .9); border: 1.5px solid var(--line); border-radius: 99px; cursor: pointer; transition: background .15s, border-color .15s, filter .15s; }
.up .up-btn:hover:not(:disabled), .up .up-btn.on { border-color: var(--accent); background: #fff; }
.up .up-btn:disabled { opacity: .5; cursor: default; }
.up .up-btn.main { color: #fff; background: linear-gradient(100deg, #e86bc0, #d64da9); border-color: transparent; box-shadow: 0 10px 20px -12px rgba(214, 77, 169, .9); }
.up .up-btn.main:hover:not(:disabled) { filter: brightness(1.06); }
.up .up-btn.danger { color: var(--bad); }
.up .up-btn.plain { background: transparent; border-color: transparent; color: var(--muted); }
.up .up-btn.big { padding: 12px 26px; font-size: 16px; }

.up .up-input { width: 100%; box-sizing: border-box; padding: 9px 14px; font: inherit; font-size: 14.5px; color: var(--ink); background: #fff; border: 1px solid var(--line); border-radius: 12px; outline: none; }
.up .up-input:focus { border-color: var(--accent); }
.up .tg-box { background: #fff; border-color: var(--line); border-radius: 12px; }
.up .tg-chip { color: #fff; background: linear-gradient(100deg, #e86bc0, #d64da9); }
.up .tg-chip button { color: #fff; }

.up-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 14px; margin: 0; padding: 0; list-style: none; }
.up-slot { display: flex; }
.up-item { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 10px; padding: 12px; background: rgba(255, 255, 255, .85); border: 1px solid #fff; border-radius: 20px; box-shadow: var(--shadow); transition: opacity .2s; }
.up-item.off { opacity: .6; }
.up-item.busy { opacity: .55; }
.up-item.bad { border-color: var(--bad); }
.up-pic { position: relative; }
@media (pointer: fine) { .up-item .up-pic { cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; } }
.up-thumb { display: block; width: 100%; height: 190px; object-fit: cover; border-radius: 14px; background: #f1eaff; }
.up-check { position: absolute; top: 10px; left: 10px; width: 22px; height: 22px; accent-color: var(--accent); cursor: pointer; }
.up .up-grip { position: absolute; left: 10px; bottom: 10px; width: 36px; height: 36px; padding: 0; font-size: 20px; line-height: 1; color: var(--ink); background: rgba(255, 255, 255, .92); border: 0; border-radius: 50%; box-shadow: 0 4px 12px rgba(32, 38, 92, .25); cursor: grab; touch-action: none; user-select: none; -webkit-user-select: none; }
.up .up-grip:disabled { opacity: .4; cursor: default; }
.up-item.dragging { z-index: 20; cursor: grabbing; transition: none; box-shadow: 0 24px 40px rgba(60, 50, 140, .35); }
.up-all input { width: 20px; height: 20px; accent-color: var(--accent); cursor: pointer; }
.up .up-x { position: absolute; top: 8px; right: 8px; width: 30px; height: 30px; padding: 0; font-size: 14px; color: var(--ink); background: rgba(255, 255, 255, .9); border: 0; border-radius: 50%; cursor: pointer; }
.up .up-x:hover:not(:disabled) { background: #fff; color: var(--bad); }
.up-file { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.up-file b { overflow: hidden; font-size: 15px; text-overflow: ellipsis; white-space: nowrap; }
.up-file small { font-size: 13px; color: var(--muted); }
.up-st { font-weight: 600; }
.up-st.bad { color: var(--bad); }
.up .up-gbtn { align-self: flex-start; padding: 6px 14px; font: inherit; font-size: 13.5px; font-weight: 600; color: var(--accent); background: var(--gold-soft); border: 0; border-radius: 99px; cursor: pointer; }
.up .up-gbtn:hover, .up .up-gbtn.on { color: #fff; background: var(--accent); }

.up-foot { position: sticky; bottom: 14px; z-index: 2; display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: 10px; padding: 12px 16px; background: rgba(255, 255, 255, .92); border: 1px solid #fff; border-radius: 22px; box-shadow: 0 12px 30px -10px rgba(100, 87, 170, .35); backdrop-filter: blur(10px); }
.up-status { flex: 1; min-width: 120px; font-size: 14px; color: var(--muted); }

@media (max-width: 720px) {
  .study.sky.up:not(.study-modal) { padding: 16px 10px 28px; }
  .up-top h1 { font-size: 24px; }
  .up-box { padding: 14px; border-radius: 18px; }
  .up-drop { padding: 28px 14px; }
  .up-acts { margin-left: 0; }
  .up-grid { grid-template-columns: 1fr; }
  .up-foot .up-btn.big { flex: 1 0 100%; }
}
</style>
