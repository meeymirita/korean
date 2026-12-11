<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { dragPointer } from '@/lib/dragdrop'

/**
 * Просмотр фото на весь экран. Слой 300 (выше окна грамматики 50); Esc закрывает только фото, а не окно под ним.
 * Увеличенное фото можно двигать: тянуть мышью, пальцем или нажатием на тачпаде (`dragPointer`), двумя пальцами по тачпаду (обычная прокрутка),
 * полосами прокрутки. Размер: ползунок, кнопки +/− и щипок на тачпаде (Ctrl + колесо). 100% это «вписано в окно».
 */
const props = defineProps<{ src: string | null; alt?: string }>()
const emit = defineEmits<{ close: [] }>()
function onKey(e: KeyboardEvent) {
  // пока фото закрыто, Esc принадлежит окнам под ним (иначе просмотрщик, всегда стоящий на странице, съедал бы его)
  if (e.key !== 'Escape' || !props.src) return
  e.stopImmediatePropagation()
  emit('close')
}

/** Размер фото в процентах от окна: ползунок сбоку, значение помнится в браузере. */
const KEY = 'photo_view_size'
const MIN = 20
const MAX = 400
const size = ref(50)
watch(size, v => {
  try { localStorage.setItem(KEY, String(v)) } catch { /* без хранилища размер просто не запомнится */ }
})
onMounted(() => {
  try {
    const v = Number(localStorage.getItem(KEY))
    if (Number.isFinite(v) && v >= MIN && v <= MAX) size.value = v
  } catch { /* хранилища нет */ }
  window.addEventListener('keydown', onKey, true)
})

const scrollEl = ref<HTMLElement | null>(null)
const win = ref({ w: 1200, h: 800 })
const nat = ref({ w: 1, h: 1 })
const measure = () => { win.value = { w: window.innerWidth, h: window.innerHeight } }
/** ширина фото в пикселях: «вписано в окно» умножить на размер в процентах */
const imgWidth = computed(() => Math.max(40, Math.min(win.value.w - 48, (win.value.h - 48) * (nat.value.w / nat.value.h)) * size.value / 100))
const big = computed(() => imgWidth.value > win.value.w - 48 || imgWidth.value * (nat.value.h / nat.value.w) > win.value.h - 48)
function onLoad(e: Event) {
  const i = e.target as HTMLImageElement
  nat.value = { w: i.naturalWidth || 1, h: i.naturalHeight || 1 }
  void centre()
}
/** при открытии и после смены размера держим середину фото в середине окна */
async function centre() {
  await nextTick()
  const el = scrollEl.value
  if (!el) return
  el.scrollLeft = (el.scrollWidth - el.clientWidth) / 2
  el.scrollTop = (el.scrollHeight - el.clientHeight) / 2
}
/** меняет размер, оставляя на месте ту точку фото, что сейчас в середине окна (доля от размера прокручиваемого поля: годится и когда фото ещё целиком в окне) */
async function setSize(v: number) {
  const next = Math.min(MAX, Math.max(MIN, Math.round(v)))
  const el = scrollEl.value
  const fx = el ? (el.scrollLeft + el.clientWidth / 2) / (el.scrollWidth || 1) : 0.5
  const fy = el ? (el.scrollTop + el.clientHeight / 2) / (el.scrollHeight || 1) : 0.5
  size.value = next
  await nextTick()
  if (el) {
    el.scrollLeft = fx * el.scrollWidth - el.clientWidth / 2
    el.scrollTop = fy * el.scrollHeight - el.clientHeight / 2
  }
}
const step = (d: number) => void setSize(size.value + d)
/** щипок на тачпаде приходит как колесо с Ctrl: меняем размер, а не масштаб всей страницы; обычное колесо и два пальца двигают фото (прокрутка) */
function onWheel(e: WheelEvent) {
  if (!e.ctrlKey) return
  e.preventDefault()
  void setSize(size.value * Math.exp(-e.deltaY * 0.01))
}
/** тянуть фото: нажали, повели: окно прокручивается следом; после протяжки нажатие на фон не закрывает фото */
let stopDrag = () => {}
let dragged = false
let from = { x: 0, y: 0, l: 0, t: 0 }
watch(scrollEl, el => {
  stopDrag()
  if (!el) return
  stopDrag = dragPointer({
    trigger: el,
    onPress: (x, y) => { from = { x, y, l: el.scrollLeft, t: el.scrollTop }; dragged = false },
    onMove: (x, y) => { el.scrollLeft = from.l - (x - from.x); el.scrollTop = from.t - (y - from.y) },
    onEnd: (_x, _y, _vx, _vy, moved) => { dragged = moved },
  })
})
function backdrop() {
  if (dragged) { dragged = false; return }
  emit('close')
}
watch(() => props.src, v => { if (v) void centre() })
onMounted(() => { measure(); window.addEventListener('resize', measure) })
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKey, true)
  window.removeEventListener('resize', measure)
  stopDrag()
})
</script>

<template>
  <Teleport to="body">
    <div v-if="src" class="pv-back" role="dialog" aria-modal="true" :aria-label="alt || 'Фото'">
      <div ref="scrollEl" class="pv-scroll" :class="{ big }" @click="backdrop" @wheel="onWheel">
        <img :src="src" :alt="alt || ''" class="pv-img" :style="{ width: imgWidth + 'px' }" draggable="false" @load="onLoad" @click.stop />
      </div>
      <div class="pv-size" role="group" aria-label="Размер фото" @click.stop>
        <button type="button" aria-label="Крупнее" :disabled="size >= MAX" @click="step(size >= 100 ? 25 : 10)">+</button>
        <span class="pv-rail"><input :value="size" type="range" :min="MIN" :max="MAX" step="5" aria-label="Размер фото" @input="setSize(Number(($event.target as HTMLInputElement).value))" /></span>
        <button type="button" aria-label="Мельче" :disabled="size <= MIN" @click="step(size > 100 ? -25 : -10)">−</button>
        <small>{{ size }}%</small>
      </div>
      <button type="button" class="pv-x" aria-label="Закрыть фото" @click.stop="emit('close')">✕</button>
    </div>
  </Teleport>
</template>

<style>
.pv-back { position: fixed; inset: 0; z-index: 300; background: rgba(32, 38, 92, .6); backdrop-filter: blur(8px); }
.pv-scroll { position: absolute; inset: 0; display: flex; padding: 24px; overflow: auto; overscroll-behavior: contain; touch-action: none; cursor: zoom-out; }
.pv-scroll.big { cursor: grab; }
.pv-scroll.big:active { cursor: grabbing; }
.pv-img { flex: none; max-width: none; height: auto; margin: auto; border-radius: 18px; box-shadow: 0 30px 80px rgba(30, 36, 100, .45); cursor: inherit; user-select: none; }
.pv-x { position: absolute; top: 18px; right: 18px; width: 40px; height: 40px; font: inherit; color: #1e2350; background: #fff; border: 0; border-radius: 50%; box-shadow: 0 6px 18px rgba(30, 36, 100, .25); cursor: pointer; }
.pv-size { position: absolute; top: 50%; right: 18px; transform: translateY(-50%); display: grid; justify-items: center; gap: 8px; padding: 10px 6px; color: #1e2350; background: rgba(255, 255, 255, .92); border-radius: 22px; box-shadow: 0 6px 18px rgba(30, 36, 100, .25); cursor: default; }
.pv-size button { width: 30px; height: 30px; font: inherit; font-size: 18px; line-height: 1; color: #1e2350; background: #f1eefc; border: 0; border-radius: 50%; cursor: pointer; transition: background .15s; }
.pv-size button:hover:not(:disabled) { background: #e2dcfa; }
.pv-size button:disabled { opacity: .4; cursor: default; }
.pv-size small { font-size: 12px; font-weight: 700; }
.pv-rail { display: block; width: 28px; height: 150px; }
.pv-rail input { width: 150px; height: 28px; margin: 0; transform-origin: 0 0; transform: translate(0, 150px) rotate(-90deg); accent-color: #8f7cf0; cursor: pointer; }
</style>
