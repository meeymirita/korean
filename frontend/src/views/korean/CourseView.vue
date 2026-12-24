<script setup lang="ts">
import { computed, defineAsyncComponent, onMounted, ref, watch } from 'vue'
import SectionHead from '@/components/korean/SectionHead.vue'
import { useQueryParam } from '@/composables/useQueryParam'
import { useProgressStore } from '@/stores/progress'
import { fetchBytes, fetchT } from '@/lib/http'

interface Material { name: string; type: string; url: string }
interface Lesson { id: string; num: string; title: string }
interface Part { part: number; lessons: Lesson[]; docs: Material[] }

const progress = useProgressStore()
const parts = ref<Part[]>([])
const part = useQueryParam('part', '1', ['1', '2'])
const current = computed(() => parts.value[Number(part.value) - 1])
const numbers: string[] = []
const number = useQueryParam('lesson', '', numbers)
const lesson = computed(() => current.value?.lessons.find(l => l.num === number.value) ?? current.value?.lessons[0])
const files = ref<Material[]>([])
const active = ref<Material>()
const PdfViewer = defineAsyncComponent(() => import('@/components/cabinet/files/PdfEditor.vue'))
const pdf = ref<ArrayBuffer>()
const pdfError = ref(false)

watch(active, async (item, _, onCleanup) => {
  pdf.value = undefined
  pdfError.value = false
  if (item?.type !== 'pdf') return
  let stale = false
  onCleanup(() => { stale = true })
  try {
    const { bytes, status } = await fetchBytes(item.url)
    if (status !== 200) throw new Error()
    if (!stale) pdf.value = bytes
  } catch {
    if (!stale) pdfError.value = true
  }
})

const loading = ref(true)
const error = ref('')
const mediaError = ref(false)
const outline = ref<HTMLDetailsElement>()
let request = 0

async function read<T>(path: string): Promise<T> {
  const res = await fetchT('/api/course' + path, { headers: { Authorization: 'Bearer ' + progress.bearer } })
  if (!res.ok) throw new Error()
  return res.json()
}

async function load() {
  error.value = ''
  loading.value = true
  try {
    const data = await read<Part[]>('')
    numbers.splice(0, numbers.length, ...data.flatMap(p => p.lessons.map(l => l.num)))
    parts.value = data
    if (!lesson.value) loading.value = false
  } catch {
    loading.value = false
    error.value = 'Не удалось открыть курс.'
  }
}

async function openLesson() {
  const token = ++request
  files.value = []
  active.value = undefined
  error.value = ''
  loading.value = !!lesson.value
  if (!lesson.value) return
  try {
    const list = await read<Material[]>('/lesson/' + lesson.value.id)
    if (token !== request) return
    files.value = list
    select(list.find(f => f.type === 'mp4') ?? list[0])
  } catch {
    if (token === request) error.value = 'Не удалось загрузить материалы урока.'
  } finally {
    if (token === request) loading.value = false
  }
}

function select(item?: Material) {
  mediaError.value = false
  active.value = item
}

function choose(item: Lesson) {
  number.value = item.num
  if (outline.value && window.innerWidth < 800) outline.value.open = false
}

onMounted(() => {
  if (outline.value) outline.value.open = window.innerWidth >= 800
  void load()
})
watch(lesson, openLesson)
</script>

<template>
  <div class="wrap course">
    <SectionHead id="course" />
    <nav aria-label="Части курса">
      <button v-for="p in parts" :key="p.part" :aria-pressed="current === p" @click="part = String(p.part) as '1' | '2'">
        <span>Часть {{ p.part }}</span> <small>{{ p.lessons.length }}</small>
      </button>
      <a v-for="doc in parts.flatMap(p => p.docs)" :key="doc.url" :href="doc.url" download>{{ doc.name }} · DOCX</a>
    </nav>
    <div class="desk">
      <details ref="outline">
        <summary>Программа курса</summary>
        <div class="lessons">
          <button v-for="item in current?.lessons" :key="item.id" :aria-current="lesson === item ? 'step' : undefined" @click="choose(item)">
            <b>{{ item.num }}</b><span>{{ item.title }}</span>
          </button>
        </div>
      </details>
      <section>
        <template v-if="lesson">
          <b>Урок {{ lesson.num }}</b>
          <h2>{{ lesson.title }}</h2>
        </template>
        <p v-if="error" role="alert">{{ error }} <button @click="load">Повторить</button></p>
        <p v-else-if="loading" role="status">Загружаю материалы…</p>
        <p v-else-if="!lesson">В этой части пока нет уроков.</p>
        <p v-else-if="!active">Материалы пока не загружены.</p>
        <template v-else>
          <video v-if="active.type === 'mp4'" :key="active.url" :src="active.url" controls playsinline preload="metadata" @error="mediaError = true" />
          <div v-else-if="active.type === 'pdf'" :key="active.url" class="pdf">
            <PdfViewer v-if="pdf" :data="pdf" readonly />
            <p v-else-if="pdfError" role="alert">Не удалось загрузить PDF. <button @click="select({ ...active })">Повторить</button></p>
            <p v-else role="status">Загружаю PDF…</p>
          </div>
          <audio v-else :key="active.url" :src="active.url" controls preload="none" @error="mediaError = true" />
          <p v-if="mediaError" role="alert">Не удалось начать воспроизведение. <button @click="openLesson">Обновить ссылки</button></p>
          <a v-if="active.type === 'pdf'" :href="active.url" target="_blank" rel="noopener">Открыть PDF в новой вкладке</a>
          <h3>Материалы урока</h3>
          <button v-for="file in files" :key="file.url" :aria-pressed="active.url === file.url" @click="select(file)">
            <small>{{ file.type === 'mp4' ? 'Видео' : file.type === 'pdf' ? 'PDF' : 'Аудио' }}</small>
            {{ file.name }}
          </button>
        </template>
      </section>
    </div>
  </div>
</template>

<style scoped>
.course { --tint: color-mix(in srgb, var(--gold) 12%, var(--surface)); }
nav, button { display: flex; align-items: center; gap: 10px; }
nav { flex-wrap: wrap; gap: 16px; margin: 20px 0; }
button, summary { cursor: pointer; color: inherit; font: inherit; }
button { border: 0; background: transparent; padding: 12px; text-align: left; border-radius: 12px; font-size: 14px; line-height: 1.45; }
button:hover, button[aria-current], button[aria-pressed=true] { background: var(--tint); }
button[aria-current], button[aria-pressed=true] { font-weight: 700; }
nav button { gap: 14px; white-space: nowrap; padding: 8px 14px; border-radius: 24px; border: 1px solid var(--line); background: var(--surface); }
nav button[aria-pressed=true] { border-color: var(--gold); }
nav small { min-width: 24px; padding: 3px 6px; border-radius: 20px; text-align: center; background: color-mix(in srgb, var(--gold) 15%, transparent); }
nav a { margin-left: auto; }
a, b, small { color: var(--gold); font-weight: 700; }
a { font-size: 14px; }
.desk { display: grid; grid-template-columns: minmax(230px, 30%) minmax(0, 1fr); align-items: start; gap: 18px; }
details, section { background: var(--surface); border: 1px solid var(--line); border-radius: 20px; padding: 12px; overflow-wrap: anywhere; }
summary { padding: 8px; font-weight: 700; }
.lessons { max-height: 65vh; overflow-y: auto; margin-top: 8px; }
.desk button { width: 100%; align-items: baseline; }
.lessons b { min-width: 32px; }
section { padding: clamp(14px, 2vw, 26px); }
h2 { font-size: clamp(19px, 2vw, 25px); margin: 6px 0 18px; line-height: 1.3; }
h3 { margin: 20px 0 6px; font-size: 16px; }
section small { min-width: 50px; }
video, audio { display: block; width: 100%; border: 0; border-radius: 12px; }
video { background: #141525; aspect-ratio: 16/9; max-height: 60vh; }
.pdf { max-height: 65vh; overflow: auto; margin-bottom: 10px; }
.pdf :deep(.pe-pages) { justify-content: safe center; }
@media (max-width: 480px) {
  nav { gap: 12px; margin: 16px 0; }
  nav button { gap: 8px; padding: 7px 9px; }
}
@media (max-width: 799px) {
  .desk { grid-template-columns: minmax(0, 1fr); gap: 12px; }
  nav a { margin-left: 0; }
}
</style>
