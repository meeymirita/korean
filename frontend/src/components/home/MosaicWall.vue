<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { layoutMosaic } from '@/lib/mosaic'

/**
 * Стена из картинок без зазоров: заполняет весь блок (главная `/` и предпросмотр в «Настройках»).
 * Раскладку считает `layoutMosaic` по пропорциям картинок и блока; на сервере блок считается 16:9, в браузере после загрузки по настоящему размеру.
 */
const props = withDefaults(defineProps<{
  items: { src: string; thumb?: string; w: number; h: number }[]
  /** ширина / высота блока; не задано: берётся размер окна */
  aspect?: number
  /** картинки выбираются нажатием (предпросмотр) */
  pickable?: boolean
  /** номер выбранной картинки */
  selected?: number
  /** всегда лёгкие превью (маленький предпросмотр) */
  light?: boolean
}>(), { aspect: undefined, selected: -1, light: false })
const emit = defineEmits<{ pick: [index: number] }>()

const win = ref(16 / 9)
const view = computed(() => props.aspect ?? win.value)
/** Из многих картинок клетки мелкие: грузим лёгкие превью, полный размер нужен, пока их немного */
const useThumb = computed(() => props.light || props.items.length > 12)
const srcOf = (i: number) => (useThumb.value ? props.items[i]!.thumb : undefined) || props.items[i]!.src
const cells = computed(() => layoutMosaic(props.items.map(it => it.w / it.h), view.value))

let raf = 0
const measure = () => {
  cancelAnimationFrame(raf)
  raf = requestAnimationFrame(() => {
    if (window.innerHeight > 0) win.value = window.innerWidth / window.innerHeight
  })
}
onMounted(() => {
  if (props.aspect) return
  win.value = window.innerWidth / Math.max(1, window.innerHeight)
  window.addEventListener('resize', measure)
})
onBeforeUnmount(() => {
  window.removeEventListener('resize', measure)
  cancelAnimationFrame(raf)
})
const pct = (v: number) => `${(v * 100).toFixed(4)}%`
</script>

<template>
  <div class="wall" data-si-skip>
    <component
      :is="pickable ? 'button' : 'div'"
      v-for="c in cells"
      :key="items[c.i]!.src"
      class="cell"
      :class="{ sel: selected === c.i, pick: pickable }"
      :style="{ left: pct(c.x), top: pct(c.y), width: pct(c.w), height: pct(c.h) }"
      :type="pickable ? 'button' : undefined"
      :aria-label="pickable ? `Картинка ${c.i + 1}` : undefined"
      :aria-pressed="pickable ? selected === c.i : undefined"
      @click="pickable && emit('pick', c.i)"
    >
      <img :src="srcOf(c.i)" alt="" draggable="false" decoding="async" :fetchpriority="c.i < 4 ? 'high' : undefined" />
      <span v-if="pickable" class="num">{{ c.i + 1 }}</span>
    </component>
  </div>
</template>

<style scoped>
/* Между картинками зазор в 2 px: у каждой клетки поле в 1 px, у края окна оно тоже 1 px */
.wall { position: absolute; inset: 0; overflow: hidden; background: #f1ecfb; }
.cell { position: absolute; display: block; box-sizing: border-box; padding: 1px; margin: 0; border: 0; background: none; }
.cell img { display: block; width: 100%; height: 100%; object-fit: cover; user-select: none; background: #e9e2f8; }
.cell.pick { cursor: pointer; }
.cell.sel { z-index: 2; }
.cell.sel img { outline: 4px solid #d64da9; outline-offset: -4px; }
.num { position: absolute; left: 6px; top: 6px; min-width: 22px; padding: 1px 6px; border-radius: 99px; background: rgba(255, 255, 255, .85); color: #1e2350; font-size: 12px; font-weight: 700; text-align: center; }
</style>
