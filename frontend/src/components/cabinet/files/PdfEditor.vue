<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref } from 'vue'
import { buildPdf, measureText, pdfChanges, type PdfNote } from '@/lib/files/pdf'

/**
 * PDF: страницы показывает pdf.js (рисуются, когда подходят к экрану), поверх можно поставить выделение (два щелчка по углам)
 * или текстовую пометку (щелчок). Сам текст PDF не меняется; пометки сохраняются в новую версию, прежняя версия остаётся.
 */
const props = defineProps<{ data: ArrayBuffer; readonly: boolean }>()
interface Pg {
  n: number
  w: number
  h: number
  /** страница повёрнута: пометки на ней недоступны */
  rotated: boolean
}
const pages = ref<Pg[]>([])
const state = reactive({ loading: true, error: '', scale: 1 })
const tool = ref<'none' | 'text' | 'mark'>('none')
const notes = ref<PdfNote[]>([])
const corner = ref<{ page: number; x: number; y: number } | null>(null)
const host = ref<HTMLElement>()
let doc: import('pdfjs-dist').PDFDocumentProxy | null = null
let task: import('pdfjs-dist').PDFDocumentLoadingTask | null = null
let seq = 1
let io: IntersectionObserver | null = null
const drawn = new Set<number>()
const NOTE_SIZE = 14

onMounted(async () => {
  try {
    const pdfjs = await import('pdfjs-dist')
    const worker = await import('pdfjs-dist/build/pdf.worker.min.mjs?url')
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default
    // pdf.js забирает переданный буфер себе: отдаём копию, исходные байты нужны для сохранения
    task = pdfjs.getDocument({ data: new Uint8Array(props.data.slice(0)) })
    doc = await task.promise
    const first = await doc.getPage(1)
    const v1 = first.getViewport({ scale: 1 })
    const avail = Math.min((host.value?.clientWidth ?? 900) - 24, 900)
    state.scale = Math.max(0.4, Math.min(2, avail / v1.width))
    const list: Pg[] = []
    for (let i = 1; i <= doc.numPages; i++) {
      const p = i === 1 ? first : await doc.getPage(i)
      const v = p.getViewport({ scale: 1 })
      list.push({ n: i, w: v.width, h: v.height, rotated: p.rotate % 360 !== 0 })
    }
    pages.value = list
    state.loading = false
    await nextTick()
    io = new IntersectionObserver(
      es => {
        for (const e of es) if (e.isIntersecting) void draw(Number((e.target as HTMLElement).dataset.n))
      },
      { rootMargin: '700px 0px' },
    )
    host.value?.querySelectorAll('.pg').forEach(el => io!.observe(el))
  } catch (e) {
    state.error = e instanceof Error ? e.message : 'не удалось открыть PDF'
    state.loading = false
  }
})
onBeforeUnmount(() => {
  io?.disconnect()
  void task?.destroy()
})

/** Рисует страницу один раз, когда она подошла к экрану. */
async function draw(n: number) {
  if (!doc || drawn.has(n)) return
  drawn.add(n)
  const canvas = host.value?.querySelector<HTMLCanvasElement>(`canvas[data-n="${n}"]`)
  if (!canvas) return
  const page = await doc.getPage(n)
  const dpr = Math.min(window.devicePixelRatio || 1, 2)
  const viewport = page.getViewport({ scale: state.scale * dpr })
  canvas.width = Math.floor(viewport.width)
  canvas.height = Math.floor(viewport.height)
  await page.render({ canvas, viewport }).promise
}

function onPage(e: MouseEvent, pg: Pg) {
  if (props.readonly || tool.value === 'none' || pg.rotated) return
  const box = (e.currentTarget as HTMLElement).getBoundingClientRect()
  const x = (e.clientX - box.left) / state.scale
  const y = (e.clientY - box.top) / state.scale
  if (tool.value === 'text') {
    const id = seq++
    notes.value.push({ id, page: pg.n - 1, kind: 'text', x, y, w: 0, h: 0, text: '', size: NOTE_SIZE })
    tool.value = 'none'
    void nextTick(() => host.value?.querySelector<HTMLElement>(`[data-nid="${id}"]`)?.focus())
  } else if (!corner.value || corner.value.page !== pg.n) {
    corner.value = { page: pg.n, x, y }
  } else {
    const c = corner.value
    corner.value = null
    const w = Math.abs(x - c.x)
    const h = Math.abs(y - c.y)
    if (w < 4 || h < 4) return
    notes.value.push({ id: seq++, page: pg.n - 1, kind: 'mark', x: Math.min(x, c.x), y: Math.min(y, c.y), w, h, text: '', size: NOTE_SIZE })
    tool.value = 'none'
  }
}
const box = (n: PdfNote) => {
  const m = n.kind === 'text' ? measureText(n.text || ' ', n.size) : { w: n.w, h: n.h }
  return { left: `${n.x * state.scale}px`, top: `${n.y * state.scale}px`, width: n.kind === 'mark' ? `${m.w * state.scale}px` : 'auto', minWidth: n.kind === 'text' ? '40px' : undefined, height: n.kind === 'mark' ? `${m.h * state.scale}px` : 'auto', fontSize: `${n.size * state.scale}px` }
}
const remove = (id: number) => (notes.value = notes.value.filter(n => n.id !== id))
const setTool = (t: 'text' | 'mark') => {
  corner.value = null
  tool.value = tool.value === t ? 'none' : t
}

const summary = computed(() => pdfChanges(notes.value.filter(n => n.kind === 'mark' || n.text.trim())))
defineExpose({
  dirty: computed(() => summary.value.count > 0),
  changes: () => ({ count: summary.value.count, lines: summary.value.lines }),
  build: () => buildPdf(props.data, notes.value),
})
</script>

<template>
  <div class="pe">
    <p v-if="state.error" class="err" role="alert">{{ state.error }}</p>
    <p v-else-if="state.loading" class="muted">Открываю PDF…</p>
    <template v-else>
      <div v-if="!readonly" class="pe-tools">
        <button type="button" :class="{ on: tool === 'text' }" :aria-pressed="tool === 'text'" @click="setTool('text')">Добавить пометку</button>
        <button type="button" :class="{ on: tool === 'mark' }" :aria-pressed="tool === 'mark'" @click="setTool('mark')">Выделить область</button>
        <span class="pe-help">
          <template v-if="tool === 'text'">Нажмите на страницу там, где нужна пометка.</template>
          <template v-else-if="tool === 'mark'">{{ corner ? 'Теперь нажмите на противоположный угол.' : 'Нажмите на первый угол области.' }}</template>
          <template v-else>Текст самого PDF не меняется: пометки и выделения ложатся поверх страницы и сохраняются новой версией.</template>
        </span>
      </div>
      <div ref="host" class="pe-pages" :class="{ pick: tool !== 'none' }">
        <div v-for="pg in pages" :key="pg.n" class="pg" :data-n="pg.n" :style="{ width: `${pg.w * state.scale}px`, height: `${pg.h * state.scale}px` }" @click="onPage($event, pg)">
          <canvas :data-n="pg.n" :style="{ width: '100%', height: '100%' }" />
          <span v-if="pg.rotated && !readonly" class="rot">страница повёрнута: пометки недоступны</span>
          <template v-for="n in notes" :key="n.id">
            <div v-if="n.page === pg.n - 1 && n.kind === 'mark'" class="nt mark" :style="box(n)" @click.stop>
              <button type="button" class="x" aria-label="Убрать выделение" @click="remove(n.id)">✕</button>
            </div>
            <div v-else-if="n.page === pg.n - 1" class="nt txt" :style="box(n)" @click.stop>
              <div :data-nid="n.id" class="nt-i" contenteditable="plaintext-only" aria-label="Текст пометки" @input="n.text = ($event.target as HTMLElement).innerText.replace(/\n$/, '')"></div>
              <button type="button" class="x" aria-label="Убрать пометку" @click="remove(n.id)">✕</button>
            </div>
          </template>
          <i v-if="corner && corner.page === pg.n" class="corner" :style="{ left: `${corner.x * state.scale}px`, top: `${corner.y * state.scale}px` }"></i>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.pe { max-width: 960px; margin: 0 auto; }
.muted, .pe-help { color: #6f6a9c; font-size: 13px; }
.err { color: #b3261e; }
.pe-tools { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding: 8px 0 10px; background: #f6f3ff; }
.pe-tools button { padding: 8px 14px; border: 1px solid #e6e2f7; border-radius: 12px; background: #fff; color: #5b55a0; font: inherit; font-size: 13px; cursor: pointer; }
.pe-tools button.on { color: #fff; border-color: transparent; background: linear-gradient(135deg, #8f7cf0, #d64da9); }
.pe-pages { display: grid; justify-content: center; gap: 14px; padding: 4px 0 40px; }
.pe-pages.pick .pg { cursor: crosshair; }
.pg { position: relative; background: #fff; box-shadow: 0 2px 14px rgba(120, 110, 200, .2); }
.nt { position: absolute; }
.nt.mark { background: rgba(255, 230, 40, .4); border: 1px solid rgba(220, 180, 0, .7); }
.nt.txt { display: flex; align-items: flex-start; gap: 2px; padding: 1px 3px; background: rgba(255, 244, 150, .92); border: 1px solid rgba(220, 180, 0, .7); color: #b3261e; font-weight: 600; line-height: 1.3; white-space: pre; }
.nt-i { min-width: 30px; outline: none; }
.x { position: absolute; top: -9px; right: -9px; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 99px; background: #6f6a9c; color: #fff; font-size: 10px; line-height: 18px; cursor: pointer; opacity: 0; }
.nt:hover .x, .nt:focus-within .x { opacity: 1; }
@media (hover: none) { .x { opacity: 1; } }
.corner { position: absolute; width: 10px; height: 10px; margin: -5px 0 0 -5px; border-radius: 99px; background: #d64da9; pointer-events: none; }
.rot { position: absolute; top: 6px; left: 6px; padding: 2px 8px; border-radius: 99px; background: #efecfb; color: #6f6a9c; font-size: 11px; }
</style>
