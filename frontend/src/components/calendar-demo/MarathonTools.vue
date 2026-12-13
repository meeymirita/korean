<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import MatchGame from '@/components/korean/MatchGame.vue'
import TypingQuiz from '@/components/korean/TypingQuiz.vue'
import { shuffle } from '@/data/korean/tasks'
import type { TWord } from '@/data/korean/trainer'
import { splitEven } from '@/data/calendarMarathon'

/**
 * Окно с готовыми тренажёрами платформы на словах и предложениях марафона: «Найди пару» (`MatchGame`, по 8 слов за раз)
 * и «Напиши перевод» (`TypingQuiz`). Оба сами пишут ответы в прогресс; предложения идут без ключа слова (`n` от 13000).
 */
const props = defineProps<{ kind: 'match' | 'type'; title: string; words: TWord[]; dir?: 'ko-ru' | 'ru-ko' }>()
const emit = defineEmits<{ close: []; result: [list: [word: string, ok: boolean][]] }>()

const ROUND = 8
const round = ref(0)
const words = ref<TWord[]>(shuffle(props.words))

/* ---------- «Найди пару»: слова частями по 8 ---------- */
const parts = computed(() => (words.value.length ? splitEven(words.value, Math.max(1, Math.ceil(words.value.length / ROUND))) : []))
const idx = ref(0)
const okAll = ref<TWord[]>([])
const wrongAll = ref<TWord[]>([])
const finished = ref(false)
const last = computed(() => idx.value + 1 >= parts.value.length)
function onNext(r: { ok: TWord[]; wrong: TWord[]; skipped: TWord[] }) {
  okAll.value.push(...r.ok)
  wrongAll.value.push(...r.wrong, ...r.skipped)
  emit('result', [...r.ok.map(w => [w.k, true] as [string, boolean]), ...[...r.wrong, ...r.skipped].map(w => [w.k, false] as [string, boolean])])
  if (last.value) finished.value = true
  else idx.value++
}
function restart(list?: TWord[]) {
  words.value = shuffle(list ?? props.words)
  idx.value = 0
  okAll.value = []
  wrongAll.value = []
  finished.value = false
  round.value++
}

function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') emit('close')
}
onMounted(() => document.addEventListener('keydown', onKey))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey))
</script>

<template>
  <Teleport to="body">
    <div class="mt-back study sky study-modal" @click.self="emit('close')">
      <div class="mt" role="dialog" aria-modal="true" :aria-label="title">
        <header>
          <b>{{ title }}</b>
          <button class="x" type="button" aria-label="Закрыть" @click="emit('close')">×</button>
        </header>
        <div class="body">
          <template v-if="kind === 'match'">
            <div v-if="!finished && parts[idx]">
              <p class="step">Часть {{ idx + 1 }} из {{ parts.length }}</p>
              <MatchGame :key="`${round}-${idx}`" :words="parts[idx]!" :show-reading="true" skippable :step-label="last ? 'Показать итог' : 'Дальше →'" @next="onNext" />
            </div>
            <div v-else class="end">
              <p class="big">{{ okAll.length }} из {{ okAll.length + wrongAll.length }}</p>
              <p class="hint">Результаты записаны в прогресс.</p>
              <div v-if="okAll.length" class="miss ok">
                <b>Пара с первого раза ({{ okAll.length }}):</b>
                <span v-for="w in okAll" :key="w.n">{{ w.k }}: {{ w.t }}</span>
              </div>
              <div v-if="wrongAll.length" class="miss">
                <b>Повторить ({{ wrongAll.length }}): «не знаю» и слова, где была ошибка</b>
                <span v-for="w in wrongAll" :key="w.n">{{ w.k }}: {{ w.t }}</span>
              </div>
              <div class="two">
                <button v-if="wrongAll.length" type="button" @click="restart(wrongAll)">Ещё раз только ошибки</button>
                <button type="button" class="go" @click="emit('close')">Готово</button>
              </div>
            </div>
          </template>
          <TypingQuiz v-else :key="round" :words="words" :dir="dir ?? 'ru-ko'" @again="restart(props.words)" @retry="restart($event)" />
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.mt-back { position: fixed; inset: 0; z-index: 200; display: grid; place-items: center; padding: 12px; background: rgba(60, 55, 110, .35); backdrop-filter: blur(3px); }
.mt { width: min(1100px, calc(100vw - 24px)); height: calc(100dvh - 24px); overflow: auto; background: #fff; border-radius: 22px; box-shadow: 0 24px 60px rgba(80, 70, 150, .3); color: #2f2c52; }
header { display: flex; align-items: center; padding: 20px 28px 8px; }
header b { font-size: 20px; }
.x { margin-left: auto; width: 34px; height: 34px; border: 0; border-radius: 99px; background: #f1effa; font-size: 22px; line-height: 1; cursor: pointer; }
.body { padding: 6px 24px 26px; font-size: 18px; }
.step { margin: 0 0 6px 4px; color: #8a86b5; font-size: 13px; }
.end { display: grid; gap: 12px; padding: 8px 6px; }
.big { margin: 0; font-size: 34px; font-weight: 800; text-align: center; }
.hint { margin: 0; text-align: center; color: #8a86b5; font-size: 13px; }
.miss { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 4px 14px; font-size: 14px; }
.miss b { grid-column: 1 / -1; }
.miss.ok { color: #2f7d5b; }
.two { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 8px; }
.two button { padding: 12px; border: 1px solid #e8e4f7; border-radius: 14px; background: #fff; font: inherit; font-weight: 700; cursor: pointer; }
.two .go { color: #fff; border: 0; background: linear-gradient(135deg, #8f7cf0, #d64da9); }
</style>
