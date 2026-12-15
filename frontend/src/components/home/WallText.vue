<script setup lang="ts">
import '@/assets/home/fonts.css'
import { computed } from 'vue'
import type { WallTextStyle } from '@/composables/useHomeMode'

/**
 * Надпись на стене (главная `/` и предпросмотр в «Настройках»): текст, шрифт, жирность, цвет, плашка и место на сетке 3×3.
 * Размер шрифта в долях меньшей стороны блока (`cqmin`), поэтому предпросмотр выглядит так же, как страница.
 */
const props = defineProps<{ t: WallTextStyle }>()

const FAMILY = {
  sans: "'Archivo', 'Noto Sans KR', sans-serif",
  ko: "'Noto Sans KR', 'Archivo', sans-serif",
  serif: "Georgia, 'Times New Roman', 'Noto Sans KR', serif",
} as const
const ALIGN = { l: 'start', c: 'center', r: 'end', t: 'start', m: 'center', b: 'end' } as const
const TEXT_ALIGN = { l: 'left', c: 'center', r: 'right' } as const

/** Цвета: тёмный текст на светлой плашке или белый на тёмной; без плашки тень, чтобы читалось на любой картинке */
const style = computed(() => {
  const { size, font, bold, color, plate, pos } = props.t
  const light = color === 'light'
  return {
    '--wt-size': `${size}cqmin`,
    '--wt-font': FAMILY[font],
    '--wt-weight': bold ? 700 : 400,
    '--wt-color': light ? '#ffffff' : '#1e2350',
    '--wt-plate': plate ? (light ? 'rgba(30, 35, 80, .62)' : 'rgba(255, 255, 255, .78)') : 'transparent',
    '--wt-box': plate ? '0 .4em 2em rgba(30, 35, 80, .22)' : 'none',
    '--wt-blur': plate ? 'blur(10px)' : 'none',
    '--wt-text-shadow': plate ? 'none' : light ? '0 .04em .5em rgba(0, 0, 0, .75)' : '0 .04em .5em rgba(255, 255, 255, .9)',
    '--wt-pad': plate ? '.45em .8em' : '0',
    '--wt-justify': ALIGN[pos[1] as keyof typeof ALIGN],
    '--wt-vertical': ALIGN[pos[0] as keyof typeof ALIGN],
    '--wt-text-align': TEXT_ALIGN[pos[1] as keyof typeof TEXT_ALIGN],
  }
})
</script>

<template>
  <div v-if="t.text.trim()" class="wt" :style="style">
    <div class="in"><p>{{ t.text }}</p></div>
  </div>
</template>

<style scoped>
.wt { position: absolute; inset: 0; z-index: 3; container-type: size; pointer-events: none; }
.in { position: absolute; inset: 0; display: grid; justify-items: var(--wt-justify); align-items: var(--wt-vertical); padding: 5cqmin; }
.wt p { margin: 0; max-width: 100%; padding: var(--wt-pad); border-radius: .5em; background: var(--wt-plate); backdrop-filter: var(--wt-blur); box-shadow: var(--wt-box); text-shadow: var(--wt-text-shadow);
  font-family: var(--wt-font); font-size: var(--wt-size); font-weight: var(--wt-weight); color: var(--wt-color); line-height: 1.25; text-align: var(--wt-text-align);
  white-space: pre-line; overflow-wrap: anywhere; word-break: keep-all; }
</style>
