<script setup lang="ts">
import { computed } from 'vue'

/** Текст с корейскими кусками, выделенными «таблетками»: правила и формулы читаются легче, чем сплошной текст. Без v-html: части режутся по регулярному выражению. */
const props = defineProps<{ text: string }>()
const RE = /(-?\(?[가-힣ㄱ-ㅣ][가-힣ㄱ-ㅣ()/·-]*\??)/
const parts = computed(() => props.text.split(RE))
</script>

<template>
  <template v-for="(p, i) in parts" :key="i"><span v-if="i % 2" class="rk">{{ p }}</span><template v-else>{{ p }}</template></template>
</template>

<style scoped>
.rk { padding: 0 6px; border-radius: 8px; background: rgba(232, 107, 192, .14); color: #b83a92; font-family: var(--ko); font-weight: 700; white-space: nowrap; }
</style>
