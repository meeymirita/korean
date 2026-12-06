<script setup lang="ts">
import Icon from '@/components/Icon.vue'
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { makeTask, type Task } from '@/data/korean/tasks'
import type { Word } from '@/data/korean/words'
import { newRound, useProgressStore } from '@/stores/progress'

const props = defineProps<{ words: Word[] }>()
const emit = defineEmits<{ done: [] }>()

const progress = useProgressStore()
/** Номер серии для журнала. */
const round = newRound()
const tasks = ref<Task[]>(
  props.words.map((w, i) => (Math.random() < 0.5 ? makeTask('tr', w, i) : makeTask('back', w, i)) ?? makeTask('tr', w, i)!).filter(Boolean),
)
const idx = ref(0)
const picked = ref<string | null>(null)
const results = ref<boolean[]>([])

const current = computed(() => tasks.value[idx.value])
const finished = computed(() => idx.value >= tasks.value.length)
const right = computed(() => results.value.filter(Boolean).length)

function answer(option: string) {
  const t = current.value
  if (!t || picked.value !== null) return
  picked.value = option
  const ok = option === t.answer
  results.value.push(ok)
  progress.record({ word: t.word, ok, source: 'review', detail: { q: `${t.title}: ${t.prompt}`, a: t.answer, y: ok ? undefined : option, r: round } })
}
function next() {
  idx.value++
  picked.value = null
}

/** Тестовая сборка для бота-игрока (docs/bot.md, `NUXT_PUBLIC_TEST_HOOKS=1`): тот же вид крючка, что у `TaskSession` (`__taskProbe`), поэтому бот играет эту серию тем же кодом. В боевой сборке крючка нет. */
const testHooks = !!useRuntimeConfig().public.testHooks
onMounted(() => {
  if (!testHooks) return
  ;(window as unknown as { __taskProbe?: unknown }).__taskProbe = {
    task: () => (current.value ? (JSON.parse(JSON.stringify(current.value)) as unknown) : null),
    state: () => ({ idx: idx.value, size: tasks.value.length, right: right.value, picked: picked.value, finished: finished.value, missed: 0 }),
  }
})
onBeforeUnmount(() => {
  if (testHooks) delete (window as unknown as { __taskProbe?: unknown }).__taskProbe
})
</script>

<template>
  <div class="rs">
    <template v-if="!finished && current">
      <div class="rs-bar">
        <span>{{ idx + 1 }} из {{ tasks.length }}</span>
        <span>верно: {{ right }}</span>
      </div>
      <div class="rs-q" :class="{ ru: current.kind === 'back' }">{{ current.prompt }}</div>
      <div class="rs-sub">{{ current.kind === 'back' ? 'Выбери слово по-корейски' : 'Выбери перевод' }}</div>
      <div class="rs-opts">
        <button
          v-for="o in current.options"
          :key="o"
          class="rs-opt"
          :class="{ ok: picked !== null && o === current.answer, bad: picked === o && o !== current.answer }"
          :disabled="picked !== null"
          @click="answer(o)"
        >
          {{ o }}
        </button>
      </div>
      <button v-if="picked !== null" class="rs-next" @click="next">{{ idx + 1 < tasks.length ? 'Дальше →' : 'Итог' }}</button>
    </template>
    <div v-else class="rs-end">
      <div class="pg-v">{{ right }} <small>из {{ tasks.length }}</small></div>
      <p><template v-if="right === tasks.length"><Icon name="sakura" /> Всё верно!</template><template v-else>Слова, в которых были ошибки, вернутся в повторение.</template></p>
      <button class="rs-start" @click="emit('done')">Готово</button>
    </div>
  </div>
</template>
