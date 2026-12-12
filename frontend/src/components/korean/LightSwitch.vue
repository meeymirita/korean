<script setup lang="ts">
import { useProgressStore } from '@/stores/progress'

/** Переключатель «Лёгкий вечер»: без новых слов в «Повторении» и без штрафов за ошибки (ответ только в журнале). Хранится в браузере. */
const progress = useProgressStore()
</script>

<template>
  <label class="ls" :class="{ on: progress.light }" title="Ошибки не отнимают очки и не снижают серию слова, в «Повторении» нет новых слов">
    <input type="checkbox" :checked="progress.light" @change="progress.setLight(($event.target as HTMLInputElement).checked)" />
    <span><b>Лёгкий вечер</b> · без новых слов и штрафов за ошибки</span>
  </label>
</template>

<style>
.study .ls { display: inline-flex; align-items: center; gap: 8px; margin: 0 0 18px; font-size: 14px; color: var(--muted); cursor: pointer; }
.study .ls input { width: 16px; height: 16px; margin: 0; accent-color: var(--gold); cursor: pointer; }
.study .ls.on { color: var(--ink); }
.review-page .ls { margin: 0; font-weight: 600; }
</style>
