<script setup lang="ts">
import { ref } from 'vue'
import Icon from '@/components/Icon.vue'
import { MOODS, type Mood } from '@/data/mood'
import { useProgressStore } from '@/stores/progress'

/**
 * «Как прошло?» на экране итога: одна отметка за показ, потом кнопки заменяются подтверждением.
 * Отметки идут в «Настроение занятий» (кабинет); экран итога создаёт компонент заново на каждый раунд.
 */
const progress = useProgressStore()
const set = ref<Mood | null>(null)
function pick(m: Mood) {
  if (set.value) return
  set.value = m
  progress.addMood(m)
}
</script>

<template>
  <div class="md" role="group" aria-label="Как прошло?">
    <template v-if="!set">
      <span class="md-q">Как прошло?</span>
      <button v-for="m in MOODS" :key="m.id" type="button" class="md-b" @click="pick(m.id)"><Icon :name="m.icon" /> {{ m.label }}</button>
    </template>
    <span v-else class="md-q">Записано: {{ MOODS.find(m => m.id === set)?.label.toLowerCase() }}</span>
  </div>
</template>
