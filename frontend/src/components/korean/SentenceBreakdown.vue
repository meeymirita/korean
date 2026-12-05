<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useGrammarModal } from '@/composables/useGrammarModal'
import '@/assets/breakdown.css'
import { analyze, SEG_LABEL, splitCandidates, type Segment } from '@/data/korean/parse'
import { wholeWords, type WholeWord } from '@/lib/wholeWord'
import AskAi from '@/components/korean/AskAi.vue'
import { breakdownContext } from '@/lib/askAi'
import { TRANSLATIONS } from '@/data/korean/translations'
import { wordOfSegment } from '@/data/korean/word-segment'

/** word: слово задания, если предложение взято как его пример (тогда оно подписано и выделено в карточках) */
/** extra: что ещё видно на экране (задание, ответ ученика): уходит модели вместе с разбором в «Спросить ИИ» */
/** translation: перевод, если предложения нет в `TRANSLATIONS` (например, предложение из «трёх времён» слова) */
/** pickable: карточки слов и глаголов нажимаются и отдают слово наружу (`pick`), так окна слов на странице «Слова» открывают друг друга */
/** pickable: ещё и частицы, окончания и связки с карточкой правила нажимаются и отдают её наружу (`rule`), кнопки «Правило →» тогда нет */
/** selfN: слово окна, его карточка не нажимается */
/** activeN, activeG: слово или правило, которое сейчас открыто в соседнем окне: его карточка подсвечена */
const props = defineProps<{ sentence: string; word?: string; extra?: string[]; translation?: string; pickable?: boolean; activeN?: number; activeG?: string; selfN?: number }>()
const emit = defineEmits<{ pick: [word: { n: number; tense?: number }]; rule: [g: string] }>()
const { open } = useGrammarModal()

const segments = computed(() => analyze(props.sentence))
const translation = computed(() => props.translation ?? TRANSLATIONS[props.sentence])
const isHit = (s: { type: string; text: string }) => {
  const w = props.word
  if (!w || s.type === 'particle' || s.type === 'unknown') return false
  const stem = w.endsWith('다') ? w.slice(0, -1) : w
  return s.text === w || (stem.length > 0 && s.text.startsWith(stem))
}
/** Пары «короткое слово + частица» (화 + 가): может быть и одним словом. Большой словарь отвечает, есть ли такое слово целиком. */
const candidates = computed(() => splitCandidates(segments.value))
const whole = ref<WholeWord[]>([])
watch(candidates, async c => {
  whole.value = []
  if (c.length && import.meta.client) whole.value = await wholeWords(c)
}, { immediate: true })
/** слово самого окна (selfN) нажимать незачем: оно уже открыто */
const pickOf = (s: Segment) => {
  const p = props.pickable ? wordOfSegment(s) : null
  return p && p.word.n === props.selfN && p.tense === undefined ? null : p
}
const ruleOf = (s: Segment) => (props.pickable && s.g ? s.g : null)
const pick = (s: Segment) => {
  const p = pickOf(s)
  if (p) emit('pick', { n: p.word.n, tense: p.tense })
  else if (ruleOf(s)) emit('rule', s.g!)
}
const hasUnknown = computed(() => segments.value.some(s => s.type === 'unknown'))
</script>

<template>
  <div class="bd">
    <div v-if="word" class="bd-cap">Пример со словом «{{ word }}»: оно выделено в разборе</div>
    <div class="bd-ko">{{ sentence }}</div>
    <div v-if="translation" class="bd-tr">«{{ translation }}»</div>

    <div class="bd-title">Как собрано</div>
    <div class="bd-cards">
      <div
        v-for="(s, i) in segments"
        :key="i"
        class="bd-card"
        :class="[s.type, { 'bd-hit': isHit(s), 'bd-pick': pickOf(s) || ruleOf(s), 'bd-active': (activeN !== undefined && pickOf(s)?.word.n === activeN) || (activeG !== undefined && ruleOf(s) === activeG) }]"
        :role="pickOf(s) || ruleOf(s) ? 'button' : undefined"
        :tabindex="pickOf(s) || ruleOf(s) ? 0 : undefined"
        :title="pickOf(s) ? 'Открыть слово рядом' : ruleOf(s) ? 'Открыть правило рядом' : undefined"
        @click="pick(s)"
        @keydown.enter.self="pick(s)"
      >
        <div class="bd-kind">{{ SEG_LABEL[s.type] }}</div>
        <div class="bd-k">{{ s.text }}</div>
        <div v-if="s.reading" class="bd-r">{{ s.reading }}</div>
        <div class="bd-g">{{ s.type === 'unknown' ? '?' : s.gloss }}</div>
        <div v-if="s.explain" class="bd-ex">{{ s.explain }}</div>
        <div v-if="pickOf(s)" class="bd-open">открыть слово ›</div>
        <!-- у глагола нажатие на карточку открывает слово, а правило (окончание) открывается этой ссылкой -->
        <button v-if="ruleOf(s) && pickOf(s)" type="button" class="bd-open bd-open-rule" @click.stop="emit('rule', s.g!)">открыть правило ›</button>
        <div v-else-if="ruleOf(s)" class="bd-open">открыть правило ›</div>
        <button v-else-if="s.g" class="bd-rule" @click.stop="open(s.g)">Правило →</button>
      </div>
    </div>
    <AskAi :context="() => breakdownContext(sentence, extra)" />
    <p v-if="whole.length" class="bd-note bd-maybe">
      <span v-for="w in whole" :key="w.token">«{{ w.token }}» может быть одним словом: <a :href="`/dict/${encodeURIComponent(w.token)}`" target="_blank" rel="noopener">{{ w.token }}</a> — {{ w.ru }} (большой словарь). Разбор выше мог ошибиться. </span>
    </p>
    <p v-if="hasUnknown" class="bd-note">«?» — этого слова нет в словаре сайта. Когда его добавят в словарь, оно появится в разборе.</p>
  </div>
</template>
