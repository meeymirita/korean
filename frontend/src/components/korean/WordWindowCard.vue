<script setup lang="ts">
import { computed } from 'vue'
import Icon from '@/components/Icon.vue'
import MarkStar from '@/components/korean/MarkStar.vue'
import SentenceBreakdown from '@/components/korean/SentenceBreakdown.vue'
import { CATN, D, similarWords } from '@/data/korean/words'
import { EXTRA } from '@/data/korean/study'
import { TENSES, TENSE_NAMES, TENSE_ORDER } from '@/data/korean/tenses'
import { TRANSLATIONS } from '@/data/korean/translations'
import { picThumb } from '@/data/korean/word-pics'
import { rootsOf } from '@/data/korean/root-syllables'
import { useShareCard } from '@/composables/useShareCard'
import type { WordWin } from '@/composables/useWordWindows'

/**
 * Одно окно слова: само слово, формы по временам, разбор примера («Как собрано»), слоги-корни и похожие слова.
 * Нажатие на слово или глагол в разборе и на похожее слово просит открыть ещё одно окно рядом (`open`), это окно остаётся.
 */
const props = defineProps<{
  win: WordWin
  /** слово окна, из которого открыли это (подпись «из слова …») */
  from?: string
  /** слово или правило окна справа: его карточка в разборе подсвечена */
  nextN?: number
  nextG?: string
}>()
const emit = defineEmits<{ open: [word: { n: number; tense?: number }]; rule: [g: string]; close: []; tense: [i: number] }>()

const word = computed(() => D.find(d => d.n === props.win.n)!)
const tenses = computed(() => TENSES[word.value.k])
/** предложение и перевод для разбора (с учётом выбранного времени) */
const shown = computed(() => {
  const s = tenses.value?.s[props.win.tense]
  return s ? { sentence: s[0], translation: s[1] } : { sentence: word.value.s, translation: undefined }
})
const similar = computed(() => similarWords(word.value, 8))
const roots = computed(() => rootsOf(word.value.k))
const tags = computed(() => word.value.c.map(c => CATN[c]).filter(Boolean))
const pic = computed(() => picThumb(word.value.k))

const { share, busy: sharing } = useShareCard()
const shareWord = () => {
  const d = word.value
  void share({ kicker: 'слово', title: d.k, sub: d.t, lines: [d.r, d.s, TRANSLATIONS[d.s] ?? ''].filter(Boolean), icon: 'sakura' }, `слово-${d.k}`)
}
</script>

<template>
  <article class="ww-win study sky" role="dialog" :aria-label="`Слово ${word.k}`" :data-win="win.id">
    <button class="sm-x" type="button" aria-label="Закрыть окно" @click="emit('close')">✕</button>
    <div class="ww-body">
    <div v-if="from" class="ww-from">из слова «{{ from }}»</div>
    <header class="ww-head">
      <img v-if="pic" class="ww-pic" :src="pic" alt="" width="256" height="256" loading="lazy" />
      <div class="ww-titles">
        <div class="ww-ko"><MarkStar kind="w" :id="word.k" />{{ word.k }}</div>
        <div class="ww-rd">{{ word.r }}</div>
        <div class="ww-tr">{{ word.t }}<small v-if="EXTRA.has(word.k)" class="w-extra" title="Слово выше начального уровня: в игры, «Сегодня» и экзамен пока не попадает">дополнительно</small></div>
        <div v-if="tags.length" class="ww-tags"><span v-for="t in tags" :key="t">{{ t }}</span></div>
      </div>
    </header>

    <section v-if="tenses" class="ww-tenses" aria-label="Формы по временам">
      <button v-for="(name, i) in TENSE_ORDER" :key="name" type="button" class="ww-tense" :class="{ on: win.tense === i }" :aria-pressed="win.tense === i" @click="emit('tense', i)">
        <span class="ww-tl">{{ TENSE_NAMES[name] }}</span>
        <span class="ww-tf">{{ tenses.f[i] }}</span>
      </button>
    </section>

    <SentenceBreakdown :sentence="shown.sentence" :translation="shown.translation" pickable :self-n="word.n" :active-n="nextN" :active-g="nextG" :extra="[`Слово из списка: ${word.k} (${word.r}) — ${word.t}`]" @pick="emit('open', $event)" @rule="emit('rule', $event)" />

    <section v-if="roots.length" class="ww-sec">
      <div class="bd-title">Из каких слогов</div>
      <div class="ww-roots">
        <span v-for="r in roots" :key="r.s + r.m" class="ww-root"><b>{{ r.s }}</b> {{ r.m }}</span>
      </div>
    </section>

    <section v-if="similar.length" class="ww-sec">
      <div class="bd-title">Похожие слова</div>
      <div class="ww-sim">
        <button v-for="s in similar" :key="s.n" type="button" class="chip" :title="s.r" @click="emit('open', { n: s.n })"><span class="ko">{{ s.k }}</span> · {{ s.t }}</button>
      </div>
    </section>

    <footer class="ww-foot">
      <button class="share-btn" type="button" :disabled="sharing" @click="shareWord"><Icon name="picture" /> Поделиться словом</button>
      <a class="share-btn" :href="`/dict/${encodeURIComponent(word.k)}`" target="_blank" rel="noopener">Большой словарь ↗</a>
    </footer>
    </div>
  </article>
</template>
