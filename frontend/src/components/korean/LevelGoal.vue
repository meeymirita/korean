<script setup lang="ts">
import { computed } from 'vue'
import { useProgressStore } from '@/stores/progress'

/** «Уровень N · звание: до следующего уровня осталось M очков» с полосой (в «Сегодня», под недельной целью). */
const progress = useProgressStore()
const info = computed(() => progress.info)
const left = computed(() => Math.max(0, info.value.span - info.value.into))
</script>

<template>
  <section class="lg" aria-label="Цель на уровень">
    <h2 class="lg-h">Уровень {{ info.level }} · {{ info.title }}</h2>
    <div class="pg-bar" role="progressbar" :aria-valuenow="Math.round(info.pct)" aria-valuemin="0" aria-valuemax="100" aria-label="Путь до следующего уровня"><i :style="{ width: info.pct + '%' }"></i></div>
    <p class="lg-s">
      <template v-if="info.max">Высший уровень достигнут.</template>
      <template v-else>До следующего уровня осталось <b>{{ left }}</b> очков (верный ответ даёт 10).</template>
    </p>
  </section>
</template>

<style>
.study .lg { max-width: 520px; margin: 0 0 18px; padding: 14px 18px; background: rgba(255, 255, 255, .7); border: 1px solid #fff; border-radius: 22px; }
.study .lg-h { margin: 0 0 8px; padding: 0; border: 0; font-size: 16px; font-weight: 700; line-height: 1.3; }
.study .lg-s { margin: 8px 0 0; font-size: 13px; color: var(--muted); }
.study .lg-s b { color: var(--ink); }
</style>
