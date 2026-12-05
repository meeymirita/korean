<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import SyllableBody from '@/components/korean/SyllableBody.vue'

/**
 * Страница «Слова» → «Корневые слоги»: лист слогов с примерами из словаря и печатная версия (A4, «Печать / PDF»).
 * Печатная копия вставляется в `body` только на время печати: при печати остальной сайт скрыт (стили в `SyllableBody.vue`).
 */
const emit = defineEmits<{ back: [] }>()
const printing = ref(false)
const stop = () => (printing.value = false)
onMounted(() => window.addEventListener('afterprint', stop))
onBeforeUnmount(() => window.removeEventListener('afterprint', stop))
async function doPrint() {
  printing.value = true
  await nextTick()
  window.print()
}
</script>

<template>
  <section class="rsyl-page" aria-label="Корневые слоги">
    <div class="api-actions">
      <button type="button" class="nw-add inbox-btn" @click="emit('back')">← К словарю</button>
      <button type="button" class="nw-add rsyl-print-btn" title="Распечатать лист или сохранить в PDF (в окне печати выбери «Сохранить как PDF»)" @click="doPrint">Печать / PDF</button>
    </div>
    <h2 class="rsyl-title">Корневые слоги <span class="ko">뿌리 음절</span></h2>
    <p class="rsyl-title-sub">слог → значение → твои слова из словаря</p>
    <SyllableBody />
    <Teleport v-if="printing" to="body">
      <div class="rsyl-print">
        <h1 class="rsyl-print-title">Корневые слоги <span>우리말</span></h1>
        <p class="rsyl-print-sub">слог → значение → слова из словаря 우리말</p>
        <SyllableBody print />
      </div>
    </Teleport>
  </section>
</template>

<style>
.study .rsyl-page { padding-bottom: 40px; }
.study .rsyl-title { margin: 18px 0 0; font-family: inherit; font-size: clamp(26px, 4vw, 36px); font-weight: 700; }
.study .rsyl-title .ko { margin-left: 8px; font-size: .55em; font-weight: 600; color: #d64da9; }
.study .rsyl-title-sub { margin: 2px 0 16px; font-size: 14px; color: var(--muted); }
.study .rsyl-print-btn { background: linear-gradient(100deg, #8f7cf0, #6c5bd6) !important; }
</style>
