<script setup lang="ts">
import { computed, ref } from 'vue'
import { shuffle } from '@/game/util'
import type { VlogLine } from '@/data/korean/vlogs'
import { styleTabs } from '@/data/korean/vlog-test'

/**
 * Тест влога-урока «Эмоции»: три вкладки по стилям речи (вежливо, неформально, формально), в каждой нужно соединить корейское слово слева с переводом справа.
 * В конце: сколько пар верно с первой попытки, слова с ошибками, кнопки «Только ошибки» и «Заново». Результат первого захода по вкладке уходит в «Историю».
 * Слова здесь формы и фразы, а не словарные слова, поэтому в общий прогресс слов не идут.
 */
const props = defineProps<{ lines: VlogLine[] }>()
const emit = defineEmits<{ finish: [r: { score: number; total: number; passed: boolean; blocks: { id: string; score: number; total: number }[] }] }>()

const tabs = computed(() => styleTabs(props.lines))
const tabId = ref('')
const cur = computed(() => tabs.value.find(t => t.id === tabId.value) ?? tabs.value[0])

const round = ref<{ k: string; t: string }[]>([])
const colL = ref<string[]>([])
const colR = ref<string[]>([])
const selL = ref('')
const selR = ref('')
const matched = ref<Set<string>>(new Set())
/** слова, в которых ошиблись в этом заходе */
const wrong = ref<Set<string>>(new Set())
const flash = ref('')
/** первый заход по вкладке (все пары) или повтор только ошибок: в «Историю» уходит только первый */
const first = ref(true)

function begin(pairs: { k: string; t: string }[], isFirst: boolean) {
  round.value = pairs
  colL.value = shuffle(pairs.map(p => p.k))
  colR.value = shuffle(pairs.map(p => p.k))
  selL.value = selR.value = ''
  matched.value = new Set()
  wrong.value = new Set()
  first.value = isFirst
}
function openTab(id: string) {
  tabId.value = id
  const t = tabs.value.find(x => x.id === id)
  if (t) begin(t.pairs, true)
}
if (tabs.value.length) openTab(tabs.value[0]!.id)

const ruOf = (k: string) => round.value.find(p => p.k === k)?.t ?? ''
const done = computed(() => round.value.length > 0 && matched.value.size === round.value.length)
const score = computed(() => round.value.filter(p => !wrong.value.has(p.k)).length)

function tap() {
  if (!selL.value || !selR.value) return
  const l = selL.value
  const r = selR.value
  if (l === r) {
    matched.value = new Set([...matched.value, l])
    if (matched.value.size === round.value.length && first.value && cur.value) {
      emit('finish', { score: score.value, total: round.value.length, passed: score.value / round.value.length >= 0.8, blocks: [{ id: cur.value.id, score: score.value, total: round.value.length }] })
    }
  } else {
    wrong.value = new Set([...wrong.value, l, r])
    flash.value = `${l}|${r}`
    setTimeout(() => (flash.value = ''), 600)
  }
  selL.value = selR.value = ''
}
function pickL(k: string) {
  if (matched.value.has(k)) return
  selL.value = selL.value === k ? '' : k
  tap()
}
function pickR(k: string) {
  if (matched.value.has(k)) return
  selR.value = selR.value === k ? '' : k
  tap()
}
const retryErrors = () => begin(round.value.filter(p => wrong.value.has(p.k)), false)
const again = () => cur.value && begin(cur.value.pairs, true)
</script>

<template>
  <div class="vm">
    <template v-if="cur">
      <div class="vm-tabs" role="tablist">
        <button v-for="t in tabs" :key="t.id" type="button" role="tab" class="vm-tab" :class="{ on: t.id === cur.id }" :aria-selected="t.id === cur.id" @click="openTab(t.id)">{{ t.title }}</button>
      </div>

      <section class="vm-box">
        <h3>{{ cur.title }}: соедини слова</h3>
        <p class="vm-dim">Нажми слово слева и его перевод справа. Верная пара остаётся, ошибку я запомню и покажу в конце.</p>

        <template v-if="!done">
          <div class="vm-cols">
            <div class="vm-col">
              <button v-for="k in colL" :key="k" type="button" class="vm-w" lang="ko" :class="{ on: selL === k, done: matched.has(k), bad: flash.startsWith(k + '|') }" :disabled="matched.has(k)" @click="pickL(k)">{{ k }}</button>
            </div>
            <div class="vm-col">
              <button v-for="k in colR" :key="k" type="button" class="vm-w" :class="{ on: selR === k, done: matched.has(k), bad: flash.endsWith('|' + k) }" :disabled="matched.has(k)" @click="pickR(k)">{{ ruOf(k) }}</button>
            </div>
          </div>
          <p class="vm-dim">Соединено {{ matched.size }} из {{ round.length }}.</p>
        </template>

        <div v-else class="vm-res" aria-live="polite">
          <p class="vm-score" :class="wrong.size ? 'mid' : 'ok'">{{ wrong.size ? `С первой попытки верно ${score} из ${round.length}` : `Всё верно: ${round.length} из ${round.length}` }}</p>
          <template v-if="wrong.size">
            <h4>Слова с ошибками</h4>
            <ul class="vm-list"><li v-for="p in round.filter(x => wrong.has(x.k))" :key="p.k"><span lang="ko">{{ p.k }}</span> = {{ p.t }}</li></ul>
          </template>
          <div class="vm-actions">
            <button v-if="wrong.size" type="button" class="vm-btn main" @click="retryErrors">Только слова с ошибками</button>
            <button type="button" class="vm-btn" :class="{ main: !wrong.size }" @click="again">Заново</button>
          </div>
        </div>
      </section>
    </template>
    <p v-else class="vm-dim">Задания для этого влога готовятся.</p>
  </div>
</template>

<style scoped>
.vm-tabs { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 14px; }
.vm-tab { border: 1px solid var(--line); border-radius: 999px; background: var(--surface); color: var(--muted); padding: 7px 16px; font: inherit; font-size: 14.5px; cursor: pointer; }
.vm-tab.on { border-color: var(--ink); background: var(--gold-soft); color: var(--ink); font-weight: 600; }
.vm-box { margin-top: 12px; padding: 14px 16px; border: 1px solid var(--line); border-radius: 18px; background: var(--surface); }
.vm-box h3 { margin: 0 0 8px; font-size: 19px; }
.vm-box h4 { margin: 14px 0 6px; font-size: 16px; }
.vm-dim { margin: 6px 0; color: var(--muted); font-size: 14px; line-height: 1.5; }
.vm-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 10px; }
.vm-col { display: grid; gap: 8px; align-content: start; }
.vm-w { border: 1px solid var(--line); border-radius: 12px; background: transparent; color: var(--ink); padding: 9px 12px; font: inherit; font-size: 15px; cursor: pointer; text-align: left; }
.vm-w.on { border-color: var(--accent); background: rgba(150, 190, 255, .22); }
.vm-w.done { border-color: var(--ok); background: var(--ok-bg); opacity: .75; }
.vm-w.bad { border-color: #d6455d; }
.vm-score { margin: 4px 0; font-size: 18px; font-weight: 700; }
.vm-score.ok { color: var(--ok); }
.vm-score.mid { color: var(--ink); }
.vm-list { margin: 6px 0 0; padding-left: 20px; display: grid; gap: 4px; font-size: 15px; }
.vm-actions { display: flex; flex-wrap: wrap; gap: 10px; }
.vm-btn { margin-top: 14px; border: 1px solid var(--line); border-radius: 999px; background: transparent; color: var(--ink); padding: 8px 18px; font: inherit; font-size: 14.5px; cursor: pointer; }
.vm-btn.main { background: var(--gold-soft); border-color: var(--gold); font-weight: 600; }
@media (max-width: 520px) { .vm-cols { gap: 8px; } }
</style>
