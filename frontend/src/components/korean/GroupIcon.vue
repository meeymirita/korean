<script setup lang="ts">
import { ICON_PATHS } from '@/lib/groupIcons'

/** Линейная иконка группы или раздела (`lib/groupIcons.ts`); цвет берёт у текста. */
defineProps<{ name: string }>()
</script>

<template>
  <svg class="gicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path v-for="(d, i) in ICON_PATHS[name] ?? []" :key="i" :d="d" />
  </svg>
</template>

<style scoped>
.gicon { display: block; width: 100%; height: 100%; }
</style>
